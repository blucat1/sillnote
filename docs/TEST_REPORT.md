# Sillnote release verification

## December 6, 2026 · local release candidate

The app was built in a new repository on macOS with Node 24.22.0, npm, and synthetic walkthrough data. The public deployment workflow reports its checks for each revision. [Release history](https://github.com/blucat1/sillnote/actions/workflows/publish.yml)

| Check | Observed result |
| --- | --- |
| Lint, strict TypeScript, and production build | Passed. The build produced the static bundle and a service worker containing 18 local app assets. |
| Domain, storage, and file tests | 11 passed. Covered condition phases, names and IDs, calendar dates, revision conflicts, deletion, file bounds, backup restoration, photo validation and blank checklist import/export. |
| Production browser suite | All 16 Chromium cases passed. Eight scenarios ran on desktop and emulated mobile. The flows exercised editing, photos, navigation, printable comparisons, invalid imports, selected-room templates, deletion, transfer between clean browser profiles, and offline reload. |
| Accessibility automation | Axe scans ran on Workspace, New walkthrough, the editor, the report and the field guide on both Chromium viewport profiles. No violations were reported for the WCAG 2.0 and 2.1 A/AA rules selected. |
| Cross-browser observation | A WebKit browser with iPhone 13 emulation created an inspection, processed a PNG, saved it, showed its report and reloaded with the note and photo intact. |
| Real browser persistence | Chrome resized a generated 2400 × 1200 PNG to a 1800 × 900 JPEG. The bytes survived a backup round trip. A competing tab's stale update was rejected. |
| Print | A synthetic report with 12 rooms, 30 items, 12 photos, and a long note produced eight populated A4 pages in Chromium. Text extraction found the last observation and identified captions. A separate changes-only example produced one page with both labeled wall illustrations. |
| Responsive review | Desktop and phone renders were inspected. No horizontal page overflow was found at tested widths of 320, 390, 750 and 1440 pixels. |

## Defects found and addressed

- A cold offline reload could miss cached script and style responses on hosts that varied their response by Origin. The worker now matches public, build-enumerated assets by URL. The browser suite verifies offline recovery after a real walkthrough edit, backup restore and deletion.
- An accessibility scan caught inconsistent visible and spoken names on the example-report control. Its caption now supplies the accessible name.
- Review showed that the introductory photo pushed saved records offscreen on returning visits. Returning renters now land directly on their records.
- Concurrent edits could leave a renter needing to recover an unsaved version. A rejected write now offers a backup of the draft. The two-tab test checks the recovered note and the independently saved version.
- The example now demonstrates a change with a paired drawing. The report identifies these drawings as illustrations and keeps room and item names with printed images across page breaks.

## Verification scope

Browser sessions used fictional names and synthetic images. Automated accessibility rules complement keyboard and visual checks. Physical-device coverage, renter peer feedback, buyer commitments and revenue have not been measured. The [research plan](RESEARCH.md) describes how to collect that evidence separately.
