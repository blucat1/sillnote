import { useId } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Camera,
  ClipboardList,
  Download,
  FileText,
  FolderOpen,
  HardDrive,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { preferredPhase, type Walkthrough } from './model';

type Props = {
  records: Walkthrough[];
  loading: boolean;
  failure: string;
  onRetry: () => void;
  onNew: () => void;
  onExample: () => void;
  onOpen: (w: Walkthrough) => void;
  onReport: (w: Walkthrough) => void;
  onBackup: (w: Walkthrough) => void;
  onDelete: (w: Walkthrough) => void;
  onImport: (file: File) => void;
};

export default function Workspace({
  records,
  loading,
  failure,
  onRetry,
  onNew,
  onExample,
  onOpen,
  onReport,
  onBackup,
  onDelete,
  onImport,
}: Props) {
  const inputId = useId();
  const hasRecords = records.length > 0;
  const Heading = hasRecords ? 'h1' : 'h2';
  return (
    <div className="page-width home">
      {!hasRecords && (
        <section className="hero" aria-labelledby="home-title">
          <div className="hero-copy">
            <div className="section-label">
              <span className="label-rule" />
              Rental condition journal
            </div>
            <h1 id="home-title">
              Your rental,
              <br />
              <em>on record.</em>
            </h1>
            <p>
              Document each room at move-in. Compare it at move-out. Keep the photos and a printable
              report together.
            </p>
            <button className="btn blue hero-action" onClick={onNew}>
              <Plus size={18} /> New walkthrough
            </button>
          </div>
          <div className="photo-board">
            <button className="hero-photo" onClick={onExample}>
              <span className="photo-window">
                <img src="./art/living-room.jpg" alt="" fetchPriority="high" />
                <span className="photo-corner tl" />
                <span className="photo-corner tr" />
                <span className="photo-corner bl" />
                <span className="photo-corner br" />
                <span className="photo-caption">
                  <Camera size={15} /> Living room
                </span>
              </span>
              <span className="print-caption">
                <span>
                  <i /> Example walkthrough
                </span>
                <strong>
                  View report <ArrowUpRight size={16} />
                </strong>
              </span>
            </button>
          </div>
        </section>
      )}
      <section
        className={hasRecords ? 'library returning' : 'library'}
        aria-labelledby="walkthrough-heading"
      >
        <div className="library-heading">
          <div>
            <div className="section-label">
              <FolderOpen size={15} /> Workspace
            </div>
            <Heading id="walkthrough-heading">Your walkthroughs</Heading>
          </div>
          <div className="library-actions">
            {hasRecords && (
              <button className="btn blue" onClick={onNew}>
                <Plus size={17} /> New walkthrough
              </button>
            )}
            <button
              className="btn outline"
              onClick={() => document.getElementById(inputId)?.click()}
            >
              <Upload size={17} />
              Restore backup
            </button>
          </div>
          <input
            type="file"
            id={inputId}
            hidden
            accept=".json,application/json"
            aria-label="Restore a walkthrough backup"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) onImport(file);
            }}
          />
        </div>
        {failure && (
          <div className="notice error" role="alert">
            {failure}{' '}
            <button className="text-button" onClick={onRetry}>
              Retry storage
            </button>
          </div>
        )}
        {loading ? (
          <p role="status">Opening this device’s records…</p>
        ) : records.length ? (
          <div className="record-list">
            {records.map((record) => {
              const items = record.rooms.flatMap((room) => room.items);
              const phase = preferredPhase(record);
              const reviewed = items.filter((item) => item[phase].condition !== 'unchecked').length;
              return (
                <article className="record-card" key={record.id}>
                  <div className="record-main">
                    <span className="record-symbol">
                      <ClipboardList />
                    </span>
                    <div>
                      <span className="phase-label">
                        {phase === 'moveIn' ? 'Move-in' : 'Move-out'}
                      </span>
                      <h3>
                        <button onClick={() => onOpen(record)}>{record.title}</button>
                      </h3>
                      <p>
                        {record.rooms.length} {record.rooms.length === 1 ? 'room' : 'rooms'} ·{' '}
                        {reviewed} of {items.length} items checked
                      </p>
                    </div>
                  </div>
                  <div className="record-actions">
                    <button className="btn outline" onClick={() => onOpen(record)}>
                      <BookOpen size={16} /> Open
                    </button>
                    <button
                      className="glyph"
                      title="View report"
                      aria-label={'View report for ' + record.title}
                      onClick={() => onReport(record)}
                    >
                      <FileText size={18} />
                    </button>
                    <button
                      className="glyph"
                      title="Download backup"
                      aria-label={'Download backup for ' + record.title}
                      onClick={() => onBackup(record)}
                    >
                      <Download size={18} />
                    </button>
                    <button
                      className="glyph danger"
                      aria-label={'Delete ' + record.title}
                      title="Delete walkthrough"
                      onClick={() => onDelete(record)}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          !failure && (
            <div className="empty-library">
              <span className="empty-illustration">
                <ClipboardList size={31} strokeWidth={1.4} />
              </span>
              <div>
                <h3>No walkthroughs yet</h3>
                <p>Start with the rooms in your rental, or restore a previous backup.</p>
              </div>
              <button className="text-button" onClick={onNew}>
                Create your first <Plus size={15} />
              </button>
            </div>
          )
        )}
        <p className="storage-foot">
          <HardDrive size={15} /> Saved in this browser. Download a backup to keep a copy or move to
          another device.
        </p>
      </section>
    </div>
  );
}
