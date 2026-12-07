import { useState } from 'react';
import { ArrowLeft, Download, Printer } from 'lucide-react';
import { conditionLabels, type Item, type Observation, type Walkthrough } from './model';
import './report.css';

type ReportProps = {
  record: Walkthrough;
  onBack: () => void;
  onBackup: () => void;
  example?: boolean;
};

function dateLabel(value: string | null | undefined) {
  if (!value) return 'Date not recorded';
  const date = new Date(value + 'T12:00:00');
  return Number.isNaN(date.getTime())
    ? 'Date not recorded'
    : date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
}

function changed(item: Item) {
  return (
    item.moveIn.condition !== 'unchecked' &&
    item.moveOut.condition !== 'unchecked' &&
    item.moveIn.condition !== item.moveOut.condition
  );
}

function ObservationText({ observation, phase }: { observation: Observation; phase: string }) {
  return (
    <div className="report-observation">
      <span className="report-phase">{phase}</span>
      <span className={`report-condition report-condition-${observation.condition}`}>
        <span aria-hidden="true" />
        {conditionLabels[observation.condition]}
      </span>
      {observation.note && <p className="report-note">{observation.note}</p>}
    </div>
  );
}

function ReportPhotos({
  item,
  roomName,
  example,
}: {
  item: Item;
  roomName: string;
  example: boolean;
}) {
  const count = Math.max(item.moveIn.photos.length, item.moveOut.photos.length);
  return Array.from({ length: count }, (_, i) => (
    <div className="report-photo-pair" key={i}>
      {(['moveIn', 'moveOut'] as const).map((key) => {
        const photo = item[key].photos[i];
        if (!photo) return <div key={key} aria-hidden="true" />;
        const phase = key === 'moveIn' ? 'Move-in' : 'Move-out';
        const illustration = example && photo.dataUrl.endsWith('.svg');
        const caption = illustration ? `${phase} illustration` : `${phase} photo ${i + 1}`;
        return (
          <figure className="report-photo" key={key}>
            <img
              src={photo.dataUrl}
              alt={example ? photo.name : `${item.label}, ${caption.toLowerCase()}`}
            />
            <figcaption>
              <span className="report-print-context">
                {roomName} · {item.label} ·{' '}
              </span>
              {caption}
            </figcaption>
          </figure>
        );
      })}
    </div>
  ));
}

export default function Report({ record, onBack, onBackup, example = false }: ReportProps) {
  const [changesOnly, setChangesOnly] = useState(false);
  const items = record.rooms.flatMap((room) => room.items);
  const changes = items.filter(changed).length;
  const compared = items.filter(
    (item) => item.moveIn.condition !== 'unchecked' && item.moveOut.condition !== 'unchecked',
  ).length;
  const photoCount = items.reduce(
    (count, item) => count + item.moveIn.photos.length + item.moveOut.photos.length,
    0,
  );
  const rooms = record.rooms
    .map((room) => ({
      ...room,
      items: changesOnly ? room.items.filter(changed) : room.items,
    }))
    .filter((room) => !changesOnly || room.items.length > 0);

  return (
    <section className="report-page" aria-labelledby="report-title">
      <div className="report-actions">
        <button type="button" className="report-back" onClick={onBack}>
          <ArrowLeft size={17} />
          Back
        </button>
        <div>
          {!example && (
            <button type="button" className="report-button" onClick={onBackup}>
              <Download size={17} />
              Download backup
            </button>
          )}
          <button
            type="button"
            className="report-button report-button-primary"
            onClick={() => window.print()}
          >
            <Printer size={17} />
            Print / Save PDF
          </button>
        </div>
      </div>
      <article className="report-sheet">
        <header className="report-heading">
          <p className="report-kicker">
            {example ? 'Example condition report' : 'Condition report'}
          </p>
          <h1 id="report-title">{record.title}</h1>
          {record.address && <p className="report-address">{record.address}</p>}
          <dl className="report-dates">
            <div>
              <dt>Move-in</dt>
              <dd>{dateLabel(record.moveInDate)}</dd>
            </div>
            <div>
              <dt>Move-out</dt>
              <dd>{dateLabel(record.moveOutDate)}</dd>
            </div>
          </dl>
        </header>
        <dl className="report-totals">
          <div>
            <dt>Rooms</dt>
            <dd>{record.rooms.length}</dd>
          </div>
          <div>
            <dt>Items compared</dt>
            <dd>
              {compared}
              <small> of {items.length}</small>
            </dd>
          </div>
          <div>
            <dt>Condition changes</dt>
            <dd>{changes}</dd>
          </div>
          <div>
            <dt>{example ? 'Images' : 'Photos'}</dt>
            <dd>{photoCount}</dd>
          </div>
        </dl>
        <div className="report-controls">
          <label>
            <input
              type="checkbox"
              checked={changesOnly}
              onChange={(event) => setChangesOnly(event.target.checked)}
            />
            Only show condition changes
          </label>
          <span>Compares items rated at both visits.</span>
        </div>
        {changesOnly && (
          <p className="report-filter-status" role="status">
            {changes
              ? `Showing ${changes} item${changes === 1 ? '' : 's'} with a changed condition.`
              : 'No items have different condition ratings at both visits.'}
          </p>
        )}
        {rooms.map((room) => (
          <section className="report-room" key={room.id} aria-label={room.name}>
            <h2>{room.name}</h2>
            {room.items.length === 0 && <p className="report-empty">No items recorded.</p>}
            {room.items.map((item) => (
              <section className="report-item" key={item.id} aria-label={item.label}>
                <div className="report-item-overview">
                  <h3>{item.label}</h3>
                  <div className="report-comparison">
                    <ObservationText observation={item.moveIn} phase="Move-in" />
                    <ObservationText observation={item.moveOut} phase="Move-out" />
                  </div>
                </div>
                <ReportPhotos item={item} roomName={room.name} example={example} />
              </section>
            ))}
          </section>
        ))}
        {!changesOnly && rooms.length === 0 && <p className="report-empty">No rooms recorded.</p>}
      </article>
    </section>
  );
}
