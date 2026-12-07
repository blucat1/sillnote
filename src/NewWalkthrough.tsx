import { useRef, useState } from 'react';
import { Check, Plus, Upload } from 'lucide-react';
import { Dialog } from './Dialog';
import { limits, makeItem, makeWalkthrough, type Room, type Walkthrough } from './model';
import { importTemplate } from './template';

const suggestions = [
  'Living room',
  'Kitchen',
  'Bedroom',
  'Bathroom',
  'Entryway',
  'Balcony',
  'Laundry room',
  'Garage',
];

export function NewWalkthrough({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (record: Walkthrough) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [address, setAddress] = useState('');
  const [date, setDate] = useState('');
  const [rooms, setRooms] = useState(suggestions.slice(0, 4));
  const [template, setTemplate] = useState<{ name: string; rooms: Room[] } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [templateError, setTemplateError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = saving || reading;
  const selected = template ? template.rooms.filter((room) => selectedIds.includes(room.id)) : [];

  async function load(file: File | undefined) {
    if (!file || busy) return;
    setTemplateError('');
    setError('');
    setReading(true);
    try {
      const imported = await importTemplate(file);
      setTemplate({ name: file.name, rooms: imported });
      setSelectedIds(imported.map((room) => room.id));
    } catch (err) {
      setTemplateError(
        err instanceof Error ? err.message : 'Could not read the checklist template.',
      );
    } finally {
      setReading(false);
    }
  }

  function resetTemplate() {
    setTemplate(null);
    setSelectedIds([]);
    setTemplateError('');
    setError('');
  }

  return (
    <Dialog title="New walkthrough" onClose={onClose} busy={busy}>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || templateError) return;
          if (!title.trim() || !(template ? selected : rooms).length) {
            setError('Name your walkthrough and select at least one room.');
            return;
          }
          setError('');
          setSaving(true);
          try {
            const record = makeWalkthrough({
              title,
              address,
              moveInDate: date,
              roomNames: template ? [] : rooms,
            });
            if (template)
              record.rooms = selected.map((room) => ({
                id: crypto.randomUUID(),
                name: room.name,
                items: room.items.map((item) => makeItem(item.label)),
              }));
            await onCreate(record);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not save this walkthrough.');
          } finally {
            setSaving(false);
          }
        }}
      >
        <p className="dialog-intro">
          Give your place a name and choose the rooms to check. You can change these later.
        </p>
        <label className="app-field">
          Walkthrough name
          <input
            autoFocus
            required
            maxLength={limits.label}
            placeholder="e.g. Maple Street apartment"
            value={title}
            disabled={saving}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="app-field">
          Address <small>Optional</small>
          <input
            maxLength={limits.address}
            autoComplete="off"
            value={address}
            disabled={saving}
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        <label className="app-field">
          Move-in date <small>Optional</small>
          <input
            type="date"
            value={date}
            disabled={saving}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <div className="sn-template-actions">
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            <Upload size={15} />
            {reading
              ? 'Reading checklist…'
              : template
                ? 'Choose another template'
                : 'Use checklist template'}
          </button>
          <input
            ref={fileInput}
            hidden
            type="file"
            accept=".json,application/json"
            aria-label="Choose a checklist template file"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void load(file);
            }}
          />
          {(template || templateError) && (
            <button type="button" className="text-button" disabled={busy} onClick={resetTemplate}>
              Use standard checklist
            </button>
          )}
        </div>
        {templateError && (
          <p className="notice error" role="alert">
            {templateError} Choose another file or use the standard checklist.
          </p>
        )}
        {template && (
          <p className="sn-template-file" role="status">
            <strong>{template.name}</strong> · {template.rooms.length}{' '}
            {template.rooms.length === 1 ? 'room' : 'rooms'}. Observations start blank.
          </p>
        )}
        <fieldset className="room-picker" disabled={busy}>
          <legend>Rooms to include</legend>
          <div>
            {template
              ? template.rooms.map((room) => {
                  const included = selectedIds.includes(room.id);
                  return (
                    <label key={room.id} className={included ? 'chosen' : ''}>
                      <input
                        type="checkbox"
                        checked={included}
                        onChange={(e) =>
                          setSelectedIds((previous) =>
                            e.target.checked
                              ? [...previous, room.id]
                              : previous.filter((id) => id !== room.id),
                          )
                        }
                      />
                      {included ? <Check size={15} /> : <Plus size={15} />}
                      <span>
                        {room.name} · {room.items.length}{' '}
                        {room.items.length === 1 ? 'item' : 'items'}
                      </span>
                    </label>
                  );
                })
              : suggestions.map((room) => (
                  <label key={room} className={rooms.includes(room) ? 'chosen' : ''}>
                    <input
                      type="checkbox"
                      checked={rooms.includes(room)}
                      onChange={(e) =>
                        setRooms(
                          e.target.checked
                            ? [...rooms, room]
                            : rooms.filter((name) => name !== room),
                        )
                      }
                    />
                    {rooms.includes(room) ? <Check size={15} /> : <Plus size={15} />}
                    {room}
                  </label>
                ))}
          </div>
        </fieldset>
        {template && (
          <details className="sn-template-review">
            <summary>Review template items</summary>
            <dl>
              {template.rooms.map((room) => (
                <div key={room.id}>
                  <dt>{room.name}</dt>
                  <dd>{room.items.map((item) => item.label).join(', ') || 'No items'}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-buttons">
          <button type="button" className="btn plain" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn blue" disabled={busy || !!templateError}>
            {saving ? 'Creating…' : 'Create walkthrough'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
