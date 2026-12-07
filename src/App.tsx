import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Check, FolderOpen, HardDrive, WifiOff, X } from 'lucide-react';
import { Dialog } from './Dialog';
import { NewWalkthrough } from './NewWalkthrough';
import Workspace from './Workspace';
import Guide from './Guide';
import Editor from './Editor';
import Report from './Report';
import { sample } from './sample';
import { exportTemplate } from './template';
import {
  deleteWalkthrough,
  exportBackup,
  importBackup,
  listWalkthroughs,
  saveWalkthrough,
} from './storage';
import type { Walkthrough } from './model';

function currentRoute() {
  return window.location.hash.slice(1) || 'workspace';
}
function message(error: unknown) {
  return error instanceof Error ? error.message : 'This action did not finish. Please try again.';
}
function download(file: Blob, filename: string) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(file);
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export default function App() {
  const [route, setRoute] = useState(currentRoute);
  const routeRef = useRef(route);
  const dirty = useRef(false);
  const setDirty = useCallback((flag: boolean) => {
    dirty.current = flag;
  }, []);
  const [records, setRecords] = useState<Walkthrough[]>([]);
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Walkthrough | null>(null);
  const [checklist, setChecklist] = useState<Walkthrough | null>(null);
  const [pendingImport, setPendingImport] = useState<Walkthrough | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [toast, setToast] = useState('');
  const [offline, setOffline] = useState(!navigator.onLine);
  const channel = useRef<BroadcastChannel | null>(null);
  const reads = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++reads.current;
    try {
      const data = await listWalkthroughs();
      if (request === reads.current && !dirty.current) {
        setRecords(data);
        setStorageError('');
      }
    } catch (err) {
      if (request === reads.current) setStorageError(message(err));
    } finally {
      if (request === reads.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const bc =
      typeof BroadcastChannel === 'function' ? new BroadcastChannel('sillnote.walkthroughs') : null;
    channel.current = bc;
    const changed = () => {
      if (!dirty.current) void refresh();
    };
    bc?.addEventListener('message', changed);
    window.addEventListener('focus', changed);
    return () => {
      bc?.close();
      channel.current = null;
      window.removeEventListener('focus', changed);
    };
  }, [refresh]);
  useEffect(() => {
    const handleHash = () => {
      const next = currentRoute();
      if (next === routeRef.current) return;
      if (dirty.current && !window.confirm('Leave without saving your walkthrough changes?')) {
        window.history.replaceState(null, '', '#' + routeRef.current);
        return;
      }
      dirty.current = false;
      routeRef.current = next;
      setRoute(next);
      window.scrollTo(0, 0);
      requestAnimationFrame(() =>
        document.getElementById('content')?.focus({ preventScroll: true }),
      );
    };
    const connection = () => setOffline(!navigator.onLine);
    window.addEventListener('hashchange', handleHash);
    window.addEventListener('online', connection);
    window.addEventListener('offline', connection);
    return () => {
      window.removeEventListener('hashchange', handleHash);
      window.removeEventListener('online', connection);
      window.removeEventListener('offline', connection);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 6000);
    return () => clearTimeout(timer);
  }, [toast]);
  const [section, id] = route.split('/');
  const selected = records.find((record) => record.id === id);
  const title =
    section === 'guide'
      ? 'Field guide'
      : section === 'example'
        ? 'Example report'
        : section === 'report'
          ? 'Condition report'
          : section === 'edit'
            ? 'Walkthrough'
            : 'Rental walkthroughs';
  useEffect(() => {
    document.title = title + ' · Sillnote';
  }, [title]);
  const go = (dest: string) => {
    window.location.hash = dest;
  };
  const save = async (next: Walkthrough) => {
    const saved = await saveWalkthrough(next, next.revision);
    ++reads.current;
    setRecords((old) => [saved, ...old.filter((r) => r.id !== saved.id)]);
    channel.current?.postMessage('updated');
    setStorageError('');
    return saved;
  };
  const start = () => {
    setNewOpen(true);
  };
  const create = async (record: Walkthrough) => {
    if (dirty.current && !window.confirm('Leave without saving your current walkthrough changes?'))
      return;
    const saved = await save(record);
    dirty.current = false;
    setNewOpen(false);
    go('edit/' + saved.id);
  };
  const backup = (record: Walkthrough) => {
    try {
      download(
        exportBackup(record),
        (record.title.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 65) || 'Walkthrough') +
          '.sillnote.json',
      );
      setToast('Backup download started.');
    } catch (err) {
      setActionError(message(err));
    }
  };
  const restore = async (file: File) => {
    setBusy(true);
    setActionError('');
    setToast('Reading backup…');
    try {
      setPendingImport(await importBackup(file));
    } catch (err) {
      setActionError(message(err));
    } finally {
      setBusy(false);
      setToast('');
    }
  };
  const nav = (dest: string, label: string, icon: React.ReactNode, active: boolean) => (
    <a
      href={'#' + dest}
      className={'nav-item' + (active ? ' active' : '')}
      aria-current={active ? 'page' : undefined}
    >
      {icon}
      {label}
    </a>
  );
  return (
    <>
      <a
        className="skip"
        href="#content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('content')?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#workspace" aria-label="Sillnote workspace">
            <img src="./mark.svg" alt="" />
            Sillnote
          </a>
          <nav aria-label="Main navigation">
            {nav('workspace', 'Workspace', <FolderOpen size={17} />, section !== 'guide')}
            {nav('guide', 'Field guide', <BookOpen size={17} />, section === 'guide')}
          </nav>
          <button
            className="local-label"
            aria-label={
              offline
                ? 'Working offline · Privacy and storage'
                : 'On this device · Privacy and storage'
            }
            onClick={() => setPrivacy(true)}
          >
            {offline ? <WifiOff size={16} /> : <HardDrive size={16} />}
            <span>{offline ? 'Working offline' : 'On this device'}</span>
          </button>
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        {section === 'workspace' ? (
          <Workspace
            records={records}
            loading={loading}
            failure={storageError}
            onRetry={() => void refresh()}
            onNew={start}
            onExample={() => go('example')}
            onOpen={(r) => go('edit/' + r.id)}
            onReport={(r) => go('report/' + r.id)}
            onDelete={(r) => {
              setActionError('');
              setPendingDelete(r);
            }}
            onImport={(file) => {
              if (!busy) void restore(file);
            }}
            onBackup={backup}
          />
        ) : section === 'guide' ? (
          <Guide onNew={start} onExample={() => go('example')} />
        ) : section === 'example' ? (
          <Report record={sample} example onBack={() => go('workspace')} onBackup={() => {}} />
        ) : section === 'report' && selected ? (
          <Report
            record={selected}
            onBack={() => go('edit/' + selected.id)}
            onBackup={() => backup(selected)}
          />
        ) : section === 'edit' && selected ? (
          <Editor
            key={selected.id}
            record={selected}
            onDirtyChange={setDirty}
            onTemplate={(record) => {
              setActionError('');
              setChecklist(record);
            }}
            onBackup={backup}
            onSave={async (next) => {
              await save(next);
            }}
            onReport={() => go('report/' + selected.id)}
          />
        ) : (
          <div className="page-width missing">
            <h1>{loading ? 'Opening walkthrough…' : 'Walkthrough unavailable'}</h1>
            {!loading && (
              <>
                <p>
                  {storageError ||
                    'This record could not be found in this browser. Restore its backup from your workspace.'}
                </p>
                <a className="btn blue" href="#workspace">
                  Open workspace
                </a>
              </>
            )}
          </div>
        )}
      </main>
      <footer className="site-footer page-width">
        <span className="footer-name">Sillnote</span>
        <div>
          <button onClick={() => setPrivacy(true)}>Privacy & storage</button>
          <a href="https://github.com/blucat1/sillnote">GitHub</a>
        </div>
      </footer>
      {newOpen && <NewWalkthrough onClose={() => setNewOpen(false)} onCreate={create} />}
      {privacy && (
        <Dialog title="Privacy & storage" onClose={() => setPrivacy(false)}>
          <p>
            Your walkthroughs and photos stay in this browser’s storage. You can use Sillnote
            without an account. GitHub Pages serves the app files and can receive ordinary web
            requests such as your IP address.
          </p>
          <p>
            Anyone with access to this browser profile may be able to open the records. Backups
            contain your notes and photos in a readable file. Keep a backup somewhere private before
            clearing browser data or changing devices.
          </p>
          <p>
            Deleting a walkthrough removes this browser’s copy. Files you’ve already downloaded stay
            on your device.
          </p>
          <div className="dialog-buttons">
            <button className="btn blue" onClick={() => setPrivacy(false)}>
              Got it
            </button>
          </div>
        </Dialog>
      )}
      {checklist && (
        <Dialog
          title="Share a blank checklist"
          onClose={() => {
            setChecklist(null);
            setActionError('');
          }}
        >
          <p>
            This template contains only room names and item labels. Review these labels before
            sharing with another renter.
          </p>
          <div className="template-preview">
            {checklist.rooms.map((room) => (
              <details key={room.id}>
                <summary>
                  {room.name} · {room.items.length} items
                </summary>
                <ul>
                  {room.items.map((item) => (
                    <li key={item.id}>{item.label}</li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
          {actionError && (
            <p role="alert" className="notice error">
              {actionError}
            </p>
          )}
          <div className="dialog-buttons">
            <button
              className="btn outline"
              onClick={() => {
                setChecklist(null);
                setActionError('');
              }}
            >
              Cancel
            </button>
            <button
              className="btn blue"
              onClick={() => {
                try {
                  download(exportTemplate(checklist), 'room-checklist.sillnote.json');
                  setChecklist(null);
                  setToast('Blank checklist download started.');
                } catch (err) {
                  setActionError(message(err));
                }
              }}
            >
              Download template
            </button>
          </div>
        </Dialog>
      )}
      {pendingDelete && (
        <Dialog
          title="Delete walkthrough?"
          busy={busy}
          onClose={() => {
            setPendingDelete(null);
            setActionError('');
          }}
        >
          <p>
            This deletes <strong>{pendingDelete.title}</strong> and its photos from this browser.
            You can restore a downloaded backup.
          </p>
          {actionError && (
            <p role="alert" className="notice error">
              {actionError}
            </p>
          )}
          <div className="dialog-buttons">
            <button
              className="btn outline"
              disabled={busy}
              onClick={() => {
                setPendingDelete(null);
                setActionError('');
              }}
            >
              Cancel
            </button>
            <button
              className="btn red"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await deleteWalkthrough(pendingDelete.id, pendingDelete.revision);
                  ++reads.current;
                  setRecords((old) => old.filter((r) => r.id !== pendingDelete.id));
                  channel.current?.postMessage('updated');
                  setPendingDelete(null);
                  setToast('Walkthrough deleted.');
                } catch (err) {
                  setActionError(message(err));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Delete walkthrough
            </button>
          </div>
        </Dialog>
      )}
      {pendingImport && (
        <Dialog
          title="Restore this backup?"
          busy={busy}
          onClose={() => {
            setPendingImport(null);
            setActionError('');
          }}
        >
          <p>
            <strong>{pendingImport.title}</strong> contains {pendingImport.rooms.length} rooms.
            Restoring creates a new copy on this device.
          </p>
          {actionError && (
            <p role="alert" className="notice error">
              {actionError}
            </p>
          )}
          <div className="dialog-buttons">
            <button
              className="btn outline"
              disabled={busy}
              onClick={() => {
                setPendingImport(null);
                setActionError('');
              }}
            >
              Cancel
            </button>
            <button
              className="btn blue"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const saved = await save(pendingImport);
                  setPendingImport(null);
                  setToast('Backup restored as a new walkthrough.');
                  go('edit/' + saved.id);
                } catch (err) {
                  setActionError(message(err));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Restore copy
            </button>
          </div>
        </Dialog>
      )}
      {actionError && !checklist && !pendingImport && !pendingDelete && (
        <Dialog title="Action could not finish" onClose={() => setActionError('')}>
          <p role="alert">{actionError}</p>
          <button className="btn outline" onClick={() => setActionError('')}>
            Close
          </button>
        </Dialog>
      )}
      {toast && !pendingImport && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
          <button aria-label="Dismiss message" onClick={() => setToast('')}>
            <X size={15} />
          </button>
        </div>
      )}
    </>
  );
}
