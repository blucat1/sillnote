import { Camera, ClipboardList, Files, HardDrive } from 'lucide-react';

export default function Guide({ onNew, onExample }: { onNew: () => void; onExample: () => void }) {
  return (
    <article className="field-guide page-width">
      <p className="section-label">
        <ClipboardList size={15} /> Field guide
      </p>
      <h1>A room-by-room walkthrough</h1>
      <p className="lede">
        Keep observations, photos, and dates together from the day you get the keys to the day you
        hand them back.
      </p>
      <div className="guide-block">
        <Camera />
        <div>
          <h2>At move-in</h2>
          <p>
            Start before unpacking when possible. Take one wide photo for context, then a close-up
            of anything you want to remember. Describe the location and what you can see. Leave an
            item unchecked until you inspect it.
          </p>
        </div>
      </div>
      <div className="guide-block">
        <ClipboardList />
        <div>
          <h2>At move-out</h2>
          <p>
            Open the same walkthrough, switch to Move-out, and revisit each item. Photograph it from
            a similar angle. Each phase has its own condition, note, and photos.
          </p>
        </div>
      </div>
      <div className="guide-block">
        <Files />
        <div>
          <h2>Make a report</h2>
          <p>
            Open Report to compare both visits side by side. Print the report, or choose Save as PDF
            in your browser’s print dialog. Share that file yourself and keep any forms your
            property manager requests.
          </p>
          <button className="text-button" onClick={onExample}>
            View the example report
          </button>
        </div>
      </div>
      <div className="guide-block">
        <HardDrive />
        <div>
          <h2>Keep a backup</h2>
          <p>
            Records are stored in this browser. Download a backup after each visit, especially
            before clearing site data or switching devices. Restore it from Workspace to create a
            separate editable copy, including photos. Backups and reports contain the details you
            enter.
          </p>
          <p>
            Sillnote makes smaller copies of photos for reports. Keep original files separately if
            you need their original resolution or metadata. After your first full online visit, the
            app can reopen offline in browsers that support service workers.
          </p>
        </div>
      </div>
      <div className="guide-block">
        <ClipboardList />
        <div>
          <h2>Share a blank checklist</h2>
          <p>
            In Property details, choose Download blank checklist to share a room layout with a
            roommate or housing office. Review the room and item names first. A renter can load it
            under New walkthrough and record their own observations.
          </p>
        </div>
      </div>
      <div className="guide-foot">
        <button className="btn blue" onClick={onNew}>
          New walkthrough
        </button>
        <a href="https://students.ucsd.edu/campus-services/housing/offcampus/offcampus-housing.html">
          UC San Diego’s move-in checklist
        </a>
      </div>
    </article>
  );
}
