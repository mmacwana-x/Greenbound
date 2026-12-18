# Greenbound (beta 0.1)

A lesson-planning app for iPad: notes, a unit mind map, a backward-design (UbD) plan, lessons, pacing, slides and a question board in one place. It installs from Safari to the Home Screen and works offline.

## What works in this build

- **Notes**: notes for any course or topic, with highlights, checklists, handwriting style, equations and links.
- **Map**: drag cards, connect them, and draw with Apple Pencil. With pen tools on, fingers scroll once a Pencil has been used. Also sticky notes, undo and redo, and zoom.
- **Plan**: the UbD template, in three stages.
- **Lesson**: an agenda with a running total against your period length, materials, safety, differentiation and notes.
- **Pacing**: the unit's school days. Tap a day to mark no school and later lessons shift forward. You can also export every lesson day as a calendar file.
- **Slides**: each deck is built from its lesson. Tap a deck to present it.
- **Question board**: the play button in the header presents it.
- **Search**: ⌘K with a keyboard.
- **Standards library**: PA STEELS, NGSS life science, practices and crosscutting concepts.
- **Settings**:
  - Appearance and four palettes
  - Fonts
  - Accessibility: text size, contrast, left-handed layout, reduce motion, readable font
  - Frameworks, including the UbD label switch
  - Connections, Account and Claude
- **Saving**: everything saves on the iPad as you go, with earlier versions in Saving and history (the cloud icon). Backups are `.greenbound` files.
- **Mail and calendar**: lessons and units open as emails in Mail. Calendar files work with Apple, Google and Outlook.

## Coming next

- Google Drive and OneDrive sync, which needs a Google Cloud project and a Microsoft app registration.
- Word and PowerPoint export, and view-only links.
- Google Classroom, Canvas, Schoology and Zotero.

## Run it on a computer

```
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs dist/
```

## Put it on your iPad (GitHub Pages)

Every push to `main` builds the app and publishes it with GitHub Actions (`.github/workflows/pages.yml`).

1. The first time only: in the repository, go to Settings › Pages and set Source to **GitHub Actions**.
2. Open https://mmacwana-x.github.io/greenbound/ in Safari on the iPad and tap Share › Add to Home Screen.
3. Open Greenbound from the Home Screen. It runs full screen and keeps working offline.

## Turn on Claude

The API key lives on a tiny server, never in the app. Follow the steps at the top of `server/claude-worker.js` (Cloudflare Workers, free tier). Then paste the worker's address into Settings › Claude and tap Test.

What Claude receives is only the open lesson, note or unit plan, and only when you ask. Drafts change nothing until you tap Add, and Add can be undone.

## Privacy

Greenbound has no account and no analytics. Data stays in the iPad's storage unless you email, export or ask Claude something. Keep student names and grades out of plans. The app is designed so it never needs them.

## Code map

- `src/store.js`: state, saving, undo and versions
- `src/theme.js`: palettes and automatic contrast
- `src/shell.jsx`: header, sidebar, details panel, Claude and popovers
- `src/modals.jsx`: settings, search, share, standards, history and units
- `src/views/`: one file per view
- `public/sw.js`: offline cache
