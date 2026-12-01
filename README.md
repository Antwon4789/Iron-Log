# IRON LOG prototype v0.1

A mobile-friendly, local-first bodybuilding journal.

## Included
- Compound locker
- Journal records (date, time, recorded amount, volume, site, notes)
- Lab result records
- Bodyweight and measurement records
- JSON backup and journal CSV export
- Responsive dark interface

## Important limitations
- This is a prototype, not a medically validated product.
- Data is stored in the browser on the current device only.
- No account login, cloud sync, encryption, or automated backup yet.
- Do not enter highly sensitive health information until secure authentication, access controls, encryption, and backup are implemented.
- It records user-entered information only; it does not recommend doses, cycles, or treatment changes.

## Publish as a home-screen web app
1. Upload these files to a GitHub repository.
2. Enable GitHub Pages for the repository (Deploy from branch, main, root).
3. Open the published HTTPS URL on iPhone Safari or Android Chrome.
4. iPhone: Share > Add to Home Screen. Android: browser menu > Install app / Add to Home screen.

GitHub Pages serves the PWA files, but local browser storage is not synced across devices. For a public multi-user product, add a secure backend and review privacy, security, and app-store requirements before launch.


## Upgrade 1: Progress charts and photos
- Bodyweight and waist charts use the progress records already stored in `ironlog_v1`.
- Progress photos are stored separately in this browser using IndexedDB.
- Photos do not sync, are not encrypted, and are not included in the JSON backup. They may be lost if browser/site data is cleared.
- Export a JSON backup from Settings before replacing app files. The existing `ironlog_v1` records are preserved by this upgrade.
