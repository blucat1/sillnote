# Sillnote

A free rental walkthrough for renters. Record what you see when you get the keys, revisit the same items at move-out, and print a comparison with photos.

**[Open Sillnote](https://blucat1.github.io/sillnote/)** · [See an example report](https://blucat1.github.io/sillnote/#example) · [Read the field guide](https://blucat1.github.io/sillnote/#guide)

[![Sillnote workspace with an example living room and a new walkthrough button](docs/workspace.jpg)](https://blucat1.github.io/sillnote/)

## Take it through a move

1. Choose **New walkthrough**. Name the place, select its rooms, and optionally enter the address or move-in date.
2. Choose a room and record a condition, a note, and photos. You can add, rename, or remove any room or checklist item. Choose **Save changes** before leaving the editor.
3. At move-out, reopen the walkthrough and switch to **Move-out**. The original notes and photos remain visible for comparison.
4. Open **View report**. Compare every item or show only condition rating changes. Choose **Print / Save PDF** to take a readable copy with you.
5. Use **Download backup** to keep an editable copy with all the photos. **Restore backup** on another device makes a new walkthrough there. To give someone an empty room list, use **Property details → Download blank checklist**. They can load the template when starting a walkthrough.

## Where the data goes

The app saves records to IndexedDB in the current browser profile. No account is required. Photo resizing, report creation, checklist generation, and backup validation run locally. Clearing site data, switching profiles, or using private browsing can remove access to your records. Keep original photos and a downloaded backup. The app’s smaller report images omit original file metadata. Anyone who can open this browser profile or your backup file may be able to read the record.

A service worker caches the application after the first successful online visit. Supported browsers can reopen the app, edit a walkthrough, and create a report offline. GitHub Pages serves static assets. App code sends no inspection data to a server and contains no analytics or advertising SDKs. GitHub project sites on the same account share a browser origin. Only deploy trusted applications on that origin. [GitHub Pages data collection](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection)

## Development and release

Use Node 24.22.0 from `.nvmrc` and the npm lockfile.

```sh
npm ci
npm run dev
```

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

React and strict TypeScript implement the interface, and Vite generates a portable static build in `dist/`. The `src/model.ts`, `storage.ts`, `photos.ts`, and `template.ts` modules contain the inspection model, transactional storage, image processing, and file formats. Each save compares the walkthrough revision inside its write transaction. A stale tab retains its edits and can export a recovery copy.

The GitHub Actions workflow tests pushes and pull requests. Successful main-branch builds publish to GitHub Pages. The build generates a versioned offline cache from the files actually shipped. A site rollback is a reviewed revert deployed through the same pipeline. No service keys or runtime server are needed.

## Project evidence

- [Product research, alternatives, and future revenue test](docs/RESEARCH.md)
- [Class presentation and two-minute demonstration](docs/DEMO.md)
- [Verification results and limits](docs/TEST_REPORT.md)

## Assets

The original Sillnote mark and wall-condition drawings were made for this project. The example uses two illustrative interiors distributed under the Pexels License. [Living room](https://www.pexels.com/photo/276724/) · [Kitchen](https://www.pexels.com/photo/1080721/) · [Pexels License](https://www.pexels.com/license/)

DM Sans and Instrument Serif are bundled locally under the SIL Open Font License. Lucide provides interface icons. License texts accompany the deployed assets. [DM Sans](public/licenses/dm-sans.txt) · [Instrument Serif](public/licenses/instrument-serif.txt) · [Lucide](public/licenses/lucide.txt) · [React](public/licenses/react.txt)

A separate public check runs after deployment and weekly. It fetches the GitHub Pages home and compares every distributed asset with its SHA-256 digest. To repeat that check against the live site, run `node scripts/check-public.mjs`.
