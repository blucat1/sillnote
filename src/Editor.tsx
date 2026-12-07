import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bath,
  BedDouble,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CookingPot,
  DoorOpen,
  Download,
  FileText,
  House,
  MapPin,
  Pencil,
  Plus,
  Save,
  Sofa,
  Trash2,
  X,
} from 'lucide-react';
import {
  conditionLabels,
  limits,
  makeItem,
  makeRoom,
  preferredPhase,
  type Condition,
  type Item,
  type Observation,
  type Photo,
  type Room,
  type Walkthrough,
} from './model';
import { Dialog } from './Dialog';
import { preparePhoto } from './photos';
import './editor.css';

type Phase = 'moveIn' | 'moveOut';

interface EditorProps {
  record: Walkthrough;
  onSave: (next: Walkthrough) => Promise<void>;
  onReport: () => void;
  onTemplate?: (record: Walkthrough) => void;
  onBackup?: (record: Walkthrough) => void;
  readOnly?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}

const phaseLabels: Record<Phase, string> = { moveIn: 'Move-in', moveOut: 'Move-out' };

function checkedCount(items: Item[], phase: Phase) {
  return items.filter((item) => item[phase].condition !== 'unchecked').length;
}

function roomIcon(name: string) {
  if (/kitchen|dining/i.test(name)) return CookingPot;
  if (/bath|shower|toilet/i.test(name)) return Bath;
  if (/bed/i.test(name)) return BedDouble;
  if (/living|lounge|family/i.test(name)) return Sofa;
  if (/entry|hall|door/i.test(name)) return DoorOpen;
  return House;
}

export default function Editor(props: EditorProps) {
  return <WalkthroughEditor key={props.record.id} {...props} />;
}

function WalkthroughEditor({
  record,
  onSave,
  onReport,
  onBackup,
  onTemplate,
  onDirtyChange,
  readOnly = false,
}: EditorProps) {
  const [draft, setDraft] = useState<Walkthrough | null>(null);
  const [phase, setPhase] = useState<Phase>(() => preferredPhase(record));
  const [chosenRoom, setChosenRoom] = useState<string | null>(record.rooms[0]?.id ?? null);
  const [expanded, setExpanded] = useState<string | null>(record.rooms[0]?.items[0]?.id ?? null);
  const [rename, setRename] = useState<string | null>(null);
  const [newRoomName, setNewRoomName] = useState<string | null>(null);
  const [propertyDetails, setPropertyDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [canRecover, setCanRecover] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [saved, setSaved] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<Photo | null>(null);
  const busy = useRef(false);
  const renameInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const current = draft ?? record;
  const room = current.rooms.find((entry) => entry.id === chosenRoom) ?? current.rooms[0];
  const dirty = draft !== null || importing || !!newRoomName?.trim();
  const locked = readOnly || saving || importing;
  const allItems = current.rooms.flatMap((area) => area.items);
  const checked = checkedCount(allItems, phase);
  const outdated = draft !== null && draft.revision !== record.revision;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    if (rename) {
      renameInput.current?.focus();
      renameInput.current?.select();
    }
  }, [rename]);

  function change(update: (previous: Walkthrough) => Walkthrough) {
    setDraft((previous) => update(previous ?? record));
    setSaved(false);
    setSaveError('');
    setCanRecover(false);
  }

  function updateRoom(id: string, update: (area: Room) => Room) {
    change((previous) => ({
      ...previous,
      rooms: previous.rooms.map((area) => (area.id === id ? update(area) : area)),
    }));
  }

  function updateItem(areaId: string, itemId: string, update: (item: Item) => Item) {
    updateRoom(areaId, (area) => ({
      ...area,
      items: area.items.map((item) => (item.id === itemId ? update(item) : item)),
    }));
  }

  function updateObservation(
    areaId: string,
    itemId: string,
    which: Phase,
    update: (observation: Observation) => Observation,
  ) {
    updateItem(areaId, itemId, (item) => ({ ...item, [which]: update(item[which]) }));
  }

  function selectRoom(area: Room) {
    setChosenRoom(area.id);
    setExpanded(area.items[0]?.id ?? null);
    setRename(null);
    setPhotoError('');
  }

  function addRoom(name: string) {
    const area = makeRoom(name);
    change((previous) => ({ ...previous, rooms: [...previous.rooms, area] }));
    setNewRoomName(null);
    selectRoom(area);
  }

  function removeRoom(area: Room) {
    if (
      !window.confirm(
        `Remove “${area.name || 'Unnamed room'}” and its move-in and move-out observations? Save changes to record this removal.`,
      )
    )
      return;
    const remaining = current.rooms.filter((entry) => entry.id !== area.id);
    change((previous) => ({
      ...previous,
      rooms: previous.rooms.filter((entry) => entry.id !== area.id),
    }));
    if (remaining[0]) selectRoom(remaining[0]);
    else {
      setChosenRoom(null);
      setExpanded(null);
      setRename(null);
    }
  }

  function addItem(area: Room) {
    const item = makeItem('New item');
    updateRoom(area.id, (entry) => ({ ...entry, items: [...entry.items, item] }));
    setExpanded(item.id);
    setRename(item.id);
  }

  function removeItem(area: Room, item: Item) {
    if (
      !window.confirm(
        `Remove “${item.label || 'Unnamed item'}” and its observations for both walkthroughs? Save changes to record this removal.`,
      )
    )
      return;
    updateRoom(area.id, (entry) => ({
      ...entry,
      items: entry.items.filter((value) => value.id !== item.id),
    }));
    setExpanded(null);
    setRename(null);
  }

  async function persist(): Promise<boolean> {
    if (busy.current) return false;
    if (!draft || readOnly) return true;
    setCanRecover(false);
    if (!draft.title.trim()) {
      setPropertyDetails(true);
      setSaveError('Enter a property name before saving.');
      return false;
    }
    if (draft.moveInDate && draft.moveOutDate && draft.moveOutDate < draft.moveInDate) {
      setPropertyDetails(true);
      setSaveError('The move-out date must be on or after the move-in date.');
      return false;
    }
    for (const area of draft.rooms) {
      const unnamedItem = area.items.find((item) => !item.label.trim());
      if (!area.name.trim() || unnamedItem) {
        selectRoom(area);
        if (area.name.trim() && unnamedItem) {
          setExpanded(unnamedItem.id);
          setRename(unnamedItem.id);
        } else setRename(area.id);
        setSaveError('Each room and item needs a name before saving.');
        return false;
      }
    }
    busy.current = true;
    setSaving(true);
    setSaveError('');
    try {
      await onSave(draft);
      setDraft(null);
      onDirtyChange?.(false);
      setSaved(true);
      setRename(null);
      return true;
    } catch (error) {
      setCanRecover(true);
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Your changes could not be saved. Your edits are still open here.',
      );
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function addPhotos(event: ChangeEvent<HTMLInputElement>, areaId: string, item: Item) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!files.length || busy.current || readOnly) return;
    setPhotoError('');
    const photoCount = allItems.reduce(
      (total, entry) => total + entry.moveIn.photos.length + entry.moveOut.photos.length,
      0,
    );
    if (
      item[phase].photos.length + files.length > limits.photosPerObservation ||
      photoCount + files.length > limits.photosPerWalkthrough
    ) {
      setPhotoError(
        'Choose fewer photos. Each item holds six per phase and each walkthrough holds 100 in total.',
      );
      return;
    }
    busy.current = true;
    setImporting(true);
    try {
      const photos: Observation['photos'] = [];
      for (const file of files) photos.push(await preparePhoto(file));
      updateObservation(areaId, item.id, phase, (value) => ({
        ...value,
        photos: [...value.photos, ...photos],
      }));
    } catch (error) {
      setPhotoError(
        error instanceof Error
          ? error.message
          : 'The photos could not be added. Choose JPEG, PNG or WebP images and try again.',
      );
    } finally {
      busy.current = false;
      setImporting(false);
    }
  }

  function renameControl(
    id: string,
    value: string,
    description: string,
    update: (name: string) => void,
  ) {
    return (
      <div className="sn-edit-name">
        <input
          ref={renameInput}
          value={value}
          aria-label={description}
          maxLength={limits.label}
          disabled={locked}
          onChange={(event) => update(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && value.trim()) {
              event.preventDefault();
              setRename(null);
            }
          }}
        />
        <button
          type="button"
          className="sn-icon"
          disabled={locked || !value.trim()}
          aria-label={`Finish renaming ${description.toLowerCase()}`}
          onClick={() => setRename((previous) => (previous === id ? null : previous))}
        >
          <Check size={17} />
        </button>
      </div>
    );
  }

  return (
    <div className="sn-editor">
      <header className="sn-editor-heading">
        <div>
          <h1>{current.title || 'Untitled property'}</h1>
          {current.address && (
            <p className="sn-address">
              <MapPin size={15} aria-hidden="true" />
              {current.address}
            </p>
          )}
        </div>
        <div className="sn-heading-actions">
          {!readOnly && (
            <button
              type="button"
              className="sn-button"
              disabled={locked}
              aria-expanded={propertyDetails}
              onClick={() => setPropertyDetails(!propertyDetails)}
            >
              <Pencil size={15} />
              Property details
            </button>
          )}
          <button
            type="button"
            className="sn-button"
            disabled={saving || importing}
            onClick={async () => {
              if (await persist()) onReport();
            }}
          >
            <FileText size={16} />
            View report
            <ArrowRight size={14} />
          </button>
        </div>
      </header>

      {propertyDetails && !readOnly && (
        <section className="sn-property" aria-label="Property details">
          <div className="sn-section-heading">
            <h2>Property details</h2>
            <button
              type="button"
              className="sn-icon"
              aria-label="Close property details"
              onClick={() => setPropertyDetails(false)}
            >
              <X size={18} />
            </button>
          </div>
          <div className="sn-property-fields">
            <label>
              Property name
              <input
                value={current.title}
                maxLength={limits.label}
                disabled={locked}
                onChange={(e) => change((previous) => ({ ...previous, title: e.target.value }))}
              />
            </label>
            <label>
              Street address
              <input
                value={current.address}
                maxLength={limits.address}
                disabled={locked}
                onChange={(e) => change((previous) => ({ ...previous, address: e.target.value }))}
              />
            </label>
            <label>
              Move-in date
              <input
                type="date"
                value={current.moveInDate}
                disabled={locked}
                onChange={(e) =>
                  change((previous) => ({ ...previous, moveInDate: e.target.value }))
                }
              />
            </label>
            <label>
              Move-out date
              <input
                type="date"
                value={current.moveOutDate}
                disabled={locked}
                onChange={(e) =>
                  change((previous) => ({ ...previous, moveOutDate: e.target.value }))
                }
              />
            </label>
          </div>
          {onTemplate && (
            <button
              type="button"
              className="sn-button sn-template-export"
              disabled={locked}
              onClick={() => onTemplate(current)}
            >
              <Download size={16} />
              Download blank checklist
            </button>
          )}
        </section>
      )}

      <div className="sn-editor-toolbar">
        <div className="sn-phase-switch" role="group" aria-label="Inspection phase">
          {(['moveIn', 'moveOut'] as const).map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={phase === value}
              disabled={importing}
              onClick={() => {
                setPhase(value);
                setPhotoError('');
              }}
            >
              {phaseLabels[value]}
            </button>
          ))}
        </div>
        {!readOnly && (
          <div className="sn-save-controls">
            <span role="status" className={'sn-save-status' + (dirty ? ' sn-unsaved' : '')}>
              {saving ? (
                'Saving…'
              ) : importing ? (
                'Preparing photos…'
              ) : dirty ? (
                'Unsaved changes'
              ) : (
                <>
                  <CheckCircle2 size={14} />
                  {saved ? 'Changes saved' : 'Saved on this device'}
                </>
              )}
            </span>
            <button
              type="button"
              className="sn-primary"
              disabled={!draft || locked}
              onClick={() => void persist()}
            >
              <Save size={15} />
              Save changes
            </button>
          </div>
        )}
      </div>
      {(saveError || outdated) && (
        <div className="sn-error" role="alert">
          <p>
            {saveError ||
              'This walkthrough changed in another tab. Your unsaved version is still open here.'}
          </p>
          {draft && onBackup && (canRecover || outdated) && (
            <button type="button" className="sn-button" onClick={() => onBackup(draft)}>
              <Download size={15} />
              Back up unsaved edits
            </button>
          )}
        </div>
      )}

      <div className="sn-editor-grid">
        <aside className="sn-room-sidebar">
          <div className="sn-sidebar-title">
            <h2>Rooms</h2>
            <span>{current.rooms.length}</span>
          </div>
          <nav aria-label="Walkthrough rooms" className="sn-room-nav">
            {current.rooms.map((area) => {
              const Icon = roomIcon(area.name);
              return (
                <button
                  type="button"
                  key={area.id}
                  aria-current={room?.id === area.id ? 'true' : undefined}
                  disabled={importing}
                  onClick={() => selectRoom(area)}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{area.name || 'Unnamed room'}</span>
                  <small>
                    {checkedCount(area.items, phase)}/{area.items.length}
                  </small>
                </button>
              );
            })}
          </nav>
          {!readOnly && (
            <button
              type="button"
              className="sn-add-room"
              disabled={locked || current.rooms.length >= limits.rooms}
              onClick={() => setNewRoomName('')}
            >
              <Plus size={16} />
              Add room
            </button>
          )}
          <div className="sn-progress-summary">
            <span>{phaseLabels[phase]} progress</span>
            <strong>
              {checked}
              <small> / {allItems.length} checked</small>
            </strong>
            <progress
              aria-label={`${phaseLabels[phase]} items checked`}
              max={Math.max(1, allItems.length)}
              value={checked}
            />
          </div>
        </aside>

        <section className="sn-room-panel" aria-label="Room observations">
          {room ? (
            <>
              <div className="sn-room-heading">
                <div className="sn-room-caption">{phaseLabels[phase]} walkthrough</div>
                <div className="sn-section-heading">
                  {rename === room.id && !readOnly ? (
                    renameControl(room.id, room.name, 'Room name', (name) =>
                      updateRoom(room.id, (area) => ({ ...area, name })),
                    )
                  ) : (
                    <h2>{room.name || 'Unnamed room'}</h2>
                  )}
                  {!readOnly && (
                    <div className="sn-icon-row">
                      <button
                        type="button"
                        className="sn-icon"
                        disabled={locked}
                        aria-label="Rename room"
                        onClick={() => setRename(room.id)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="sn-icon sn-remove"
                        disabled={locked}
                        aria-label="Remove room"
                        onClick={() => removeRoom(room)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}
                </div>
                <p>
                  {checkedCount(room.items, phase)} of {room.items.length} items checked
                </p>
              </div>
              <div className="sn-items">
                {room.items.map((item) => {
                  const observation = item[phase],
                    open = expanded === item.id;
                  return (
                    <article className={'sn-item' + (open ? ' sn-item-open' : '')} key={item.id}>
                      <div className="sn-item-head">
                        <button
                          type="button"
                          aria-expanded={open}
                          aria-controls={`item-${item.id}`}
                          className="sn-item-toggle"
                          disabled={importing}
                          onClick={() => {
                            setExpanded(open ? null : item.id);
                            setPhotoError('');
                            setRename(null);
                          }}
                        >
                          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          <span>{item.label || 'Unnamed item'}</span>
                        </button>
                        <label className={'sn-condition sn-' + observation.condition}>
                          <span className="sn-dot" aria-hidden="true" />
                          <select
                            aria-label={`Condition for ${item.label || 'unnamed item'}`}
                            value={observation.condition}
                            disabled={locked}
                            onChange={(e) => {
                              const condition = e.target.value as Condition;
                              updateObservation(room.id, item.id, phase, (value) => ({
                                ...value,
                                condition,
                              }));
                            }}
                          >
                            {Object.entries(conditionLabels).map(([value, label]) => (
                              <option key={value} value={value}>
                                {label}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={12} aria-hidden="true" />
                        </label>
                      </div>
                      {open && (
                        <div className="sn-item-body" id={`item-${item.id}`}>
                          {!readOnly &&
                            rename === item.id &&
                            renameControl(item.id, item.label, 'Item name', (label) =>
                              updateItem(room.id, item.id, (entry) => ({ ...entry, label })),
                            )}
                          {phase === 'moveOut' && (
                            <div className="sn-baseline">
                              <strong>
                                <ArrowLeftRight size={15} />
                                Move-in record
                              </strong>
                              <span>{conditionLabels[item.moveIn.condition]}</span>
                              {item.moveIn.note && <p>{item.moveIn.note}</p>}
                              {!!item.moveIn.photos.length && (
                                <div className="sn-photos">
                                  {item.moveIn.photos.map((photo) => (
                                    <figure key={photo.id}>
                                      <button
                                        type="button"
                                        className="sn-photo-zoom"
                                        aria-label={`Enlarge move-in photo ${photo.name}`}
                                        onClick={() => setPreviewPhoto(photo)}
                                      >
                                        <img src={photo.dataUrl} alt={photo.name} loading="lazy" />
                                      </button>
                                      <figcaption>{photo.name}</figcaption>
                                    </figure>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                          <label className="sn-note">
                            Condition notes
                            <textarea
                              rows={3}
                              maxLength={limits.note}
                              disabled={locked}
                              value={observation.note}
                              placeholder={
                                readOnly
                                  ? 'No notes recorded.'
                                  : 'Describe what you found and where.'
                              }
                              onChange={(e) => {
                                const note = e.target.value;
                                updateObservation(room.id, item.id, phase, (value) => ({
                                  ...value,
                                  note,
                                }));
                              }}
                            />
                          </label>
                          {!!observation.photos.length && (
                            <div className="sn-photos">
                              {observation.photos.map((photo) => (
                                <figure key={photo.id}>
                                  <button
                                    type="button"
                                    className="sn-photo-zoom"
                                    aria-label={`Enlarge ${phaseLabels[phase].toLowerCase()} photo ${photo.name}`}
                                    onClick={() => setPreviewPhoto(photo)}
                                  >
                                    <img src={photo.dataUrl} alt={photo.name} loading="lazy" />
                                  </button>
                                  {!readOnly && (
                                    <button
                                      type="button"
                                      className="sn-photo-remove"
                                      disabled={locked}
                                      aria-label={`Remove photo ${photo.name}`}
                                      onClick={() => {
                                        if (
                                          window.confirm(
                                            `Remove “${photo.name}” from this observation?`,
                                          )
                                        )
                                          updateObservation(room.id, item.id, phase, (value) => ({
                                            ...value,
                                            photos: value.photos.filter((p) => p.id !== photo.id),
                                          }));
                                      }}
                                    >
                                      <X size={14} />
                                    </button>
                                  )}
                                  <figcaption>{photo.name}</figcaption>
                                </figure>
                              ))}
                            </div>
                          )}
                          {!readOnly && (
                            <div className="sn-item-actions">
                              <input
                                ref={photoInput}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                multiple
                                hidden
                                aria-label={`Photo upload for ${item.label}`}
                                disabled={locked}
                                onChange={(event) => void addPhotos(event, room.id, item)}
                              />
                              <button
                                type="button"
                                className="sn-button sn-photo-button"
                                disabled={
                                  locked || observation.photos.length >= limits.photosPerObservation
                                }
                                onClick={() => photoInput.current?.click()}
                              >
                                <Camera size={16} />
                                {importing ? 'Preparing…' : 'Add photos'}
                              </button>
                              <div className="sn-icon-row">
                                <button
                                  type="button"
                                  className="sn-icon"
                                  disabled={locked}
                                  aria-label="Rename item"
                                  onClick={() => setRename(item.id)}
                                >
                                  <Pencil size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="sn-icon sn-remove"
                                  disabled={locked}
                                  aria-label="Remove item"
                                  onClick={() => removeItem(room, item)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </div>
                          )}
                          {photoError && (
                            <p role="alert" className="sn-error">
                              {photoError}
                            </p>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
                {!room.items.length && (
                  <p className="sn-room-empty">
                    No items in this room yet.{!readOnly && ' Add an item to record its condition.'}
                  </p>
                )}
              </div>
              {!readOnly && (
                <div className="sn-room-footer">
                  <button
                    type="button"
                    className="sn-button"
                    disabled={locked || room.items.length >= limits.items}
                    onClick={() => addItem(room)}
                  >
                    <Plus size={16} />
                    Add item
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="sn-no-room">
              <ClipboardList size={30} />
              <h2>Add your first room</h2>
              <p>Keep each room’s conditions, notes and photos together.</p>
              {!readOnly && (
                <button
                  type="button"
                  className="sn-primary"
                  disabled={locked}
                  onClick={() => setNewRoomName('')}
                >
                  <Plus size={16} />
                  Add a room
                </button>
              )}
            </div>
          )}
        </section>
      </div>
      {newRoomName !== null && (
        <Dialog title="Add a room" onClose={() => setNewRoomName(null)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (newRoomName.trim()) addRoom(newRoomName.trim());
            }}
          >
            <label className="app-field">
              Room name
              <input
                autoFocus
                required
                maxLength={limits.label}
                value={newRoomName}
                placeholder="e.g. Upstairs bathroom"
                onChange={(event) => setNewRoomName(event.target.value)}
              />
            </label>
            <div className="dialog-buttons">
              <button type="button" className="btn plain" onClick={() => setNewRoomName(null)}>
                Cancel
              </button>
              <button type="submit" className="btn blue" disabled={!newRoomName.trim()}>
                Add room
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {previewPhoto && (
        <Dialog title={previewPhoto.name} onClose={() => setPreviewPhoto(null)}>
          <img src={previewPhoto.dataUrl} alt={previewPhoto.name} className="sn-photo-preview" />
        </Dialog>
      )}
    </div>
  );
}
