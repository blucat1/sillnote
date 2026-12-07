# Sillnote in two minutes

**The problem.** A renter photographs a scratch when they move in. A year later the photo is somewhere in their camera roll. They need the room, location, date, and description alongside it when they revisit the apartment.

**The product.** Sillnote gives the renter the same checklist at move-in and move-out. It works in a browser on a phone or laptop and can produce both a readable report and an editable backup. [Open the app](https://blucat1.github.io/sillnote/)

| Time | Show the class |
| --- | --- |
| 0:00–0:20 | Open the example and turn on **Only show condition changes**. Point out the paired light-switch illustrations. Explain why an unchecked item stays out of the change count. |
| 0:20–0:50 | Return to Workspace, choose **New walkthrough**, and create a fictional apartment. Select a room, record visible wear, add a short location note and a nonpersonal photo, then save. |
| 0:50–1:15 | Switch to Move-out, revisit the item, and record its new condition. Open the report to see both observations and use the browser’s print preview. |
| 1:15–1:40 | Download a backup, reopen the workspace, and restore it. The restore creates a separate editable copy. A blank checklist template can instead be distributed across an orientation group. |
| 1:40–2:00 | Explain the tradeoff. Browser-local processing keeps interior photos off an application server, but a renter must keep a backup before changing devices or clearing storage. Describe the housing-office workshop pricing test. |

## How AI assisted the build

Separate agents researched the market, built and reviewed the editor, checked local storage and photo handling, and tested report layout. Browser tests caught an offline asset-loading failure. Independent interface review led to a shorter returning-user workspace and a paired before/after example. The release workflow repeats automated checks before publishing.

## Peer testing

Give classmates a fictional room, a nonpersonal image, and a fresh browser profile. Ask them to create both observations, print a report, and restore their backup without coaching. Record tasks completed, points of hesitation and one change prompted by their feedback. Use consented observations. Independent agent reviews and automated tests do not supply human feedback.
