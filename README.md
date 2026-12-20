# Greenbound (Beta 5.0)

A lesson-planning app for iPad: notes, a unit mind map, a backward-design (UbD) plan, lessons, pacing, slides and a question board in one place. It installs from Safari to the Home Screen and works offline.

## Release notes

### Beta 5.0 (2026-12-20)

Close to launch. One rule throughout: only what you're using is on screen.

**Today** (was Home)
- One large Next lesson card with Teach, which starts the lesson's slides.
- Units as cards with cover art and lessons taught.
- To do as sticky notes. Check one and it peels off; + adds a note to your "To do" checklist.
- The note map is off Today. Switch widgets on or off under Menu › Show on Today.

**Unit covers**
- 23 line-art covers, one per subject: sciences, English and languages, math, social sciences, the arts, engineering and technology.
- A unit picks one from its course name; press and hold a unit for Choose cover.

**Less on screen**
- The page bar shows Today, Library and Plan. Notes, Board, Lesson, Pacing and Slides are under Menu › Pages, and ⌘1–8 still work.
- A unit opens to its lessons, with a Lessons / Plan switch for the UbD stages.
- The notebook's Pencil tray folds to the tool in hand; the arrow opens the rest.

## Beta 5.1

**5.1.2**
- Checked with the taste-skill layout tool at five screen widths (1440, 1024, 768, 390, 320, plus larger text and reduced motion): no layout findings left.
- Empty Today shows "No lessons scheduled" with a real Start a unit button in the middle of the card.
- Text links have a full 44-point tap area.
- The opening animation is shorter, and skipped with Reduce Motion.
- Pacing days drop the lesson codes; task days say Task.

**5.1.1**
- Every page sits in the glass page bar, so Board is always one tap from Plan. On iPhone the bar scrolls: swipe it to bring the rest into view. The More button and the menu's Pages list are gone.
- NGSS tags are quiet gray chips with a colored dot for practice, idea or concept.
- iPhone: lesson agenda steps get a full-width line; the pacing week fits the screen with its settings tidied above it.
- Review on Today says "No cards" instead of a tip.

- **Account on Today.** A small account button with a sync check sits in the top left of Today, with its own menu: sync now, account and sync, version history. It balances the main menu on the right.
- **Plan first.** A unit opens on Plan, with Lessons beside it.
- **Quieter Plan page.** The text formatting bar stays hidden until you type in a text box, then slides in.

**Tidier phone** (5.0.5)
- One glass menu on iPhone, the same one as on iPad: search, Claude, standards and settings sit in its top row; account, pages, Today widgets and sharing fold underneath.
- Arrange Today from the menu's Show on Today section.
- Switches (Lessons and Plan, Appearance, lesson arc and others) use the Liquid Glass look.
- Today cards on iPhone fit their content; the To do + no longer touches the first sticky note; long unit titles get their own row.
- The source lines under Plan with prompts are gone.

**Less text** (5.0.4)
- Every place you type looks the same: a soft shaded tab with a typewriter line that turns your accent color while you type.
- Placeholders are a short name and "…"; no example text.
- Instructions that only repeated the obvious are gone; warnings that protect your work stay, shorter.

**Board and plan, together** (5.0.3)
- Plan with prompts: four short questions build the unit. You give the understanding, the question students wonder about, the task, and how many lessons and minutes; it fills the goal cards and a lesson arc (storyline, 5E, design or backward design) with timed agendas. New units start here. Lessons you've edited are kept if you run it again.
- The board's + adds a lesson, card, sticky note or photo where you're looking, in one tap.
- Select a lesson on the board to set its days and agenda minutes right there.
- Plan lists lessons in board order and can add lessons or run the prompts; both pages share one way of adding a lesson.

**Polish and security** (5.0.2)
- Unit covers have a dark version: light ink on charcoal, same colours.
- The New button on Today is the Greenbound pen.
- Slides shows each deck once; a corner button links or unlinks Google Slides.
- Security, from a vibe-check audit:
  - Notes from a backup, a transfer or sync are cleaned before they show, so hidden scripts in them can't run.
  - The app sets its own Content Security Policy: scripts only from this site and jsDelivr, frames only from Google Slides.
  - Text recognition's script is pinned by hash.
  - The Claude worker refuses every request until ALLOWED_ORIGIN is set.

**Google Slides** (5.0.1)
- In Slides, Use Google Slides links a lesson to a Google Slides deck. Teach and Present then play it in Google's own player, keeping transitions, animations, video and links.
- Open in Google Slides switches to Google's full presenting mode, with speaker notes, presenter view and audience Q&A.
- The deck must be shared as Anyone with the link, or published to the web. Only docs.google.com deck links are accepted.
- Today's heading is now just the date.

**Fixed**
- The handwriting, code and Atkinson Hyperlegible fonts load again (Beta 4 had broken their loading).


### Beta 4 (2026-12-20)

**Apple Pencil**
- Notebook pages no longer scroll or zoom under the Pencil while you write.
- Strokes have an even, consistent width. Pressure is now off by default; turn it on under Settings › Apple Pencil.
- Strokes you already drew redraw with the new width.

**Look and feel**
- New type: Inter, on Apple's type scale.
- Paper tones in Light, matte in Dark, with forest green as the one brand color.
- Thin edges on cards instead of shadows; corner sizes follow the design system.
- Each screen has one filled button. Present is now a plain circle in the header.
- One accent color for the whole app: Forest, Chambray, Poppy or Matte (Settings › Appearance › Accent). It colors buttons, today's date, the mind map, plan stages and the sidebar, with a lighter shade in Dark.
- NGSS tags are blue (SEP), orange (DCI) and green (CCC), always with their label.
- Plan stage numbers use the brand green.
- The pen mark is the app icon and appears at the top of the sidebar and on the start screen.

**Import from GoodNotes and other apps**
- Library › + › Import files takes many files at once: PDFs become notebooks you can write on, and .md or .txt files become notes.
- A .zip opens in place and keeps its folders. To bring over GoodNotes: in GoodNotes, turn on Auto-backup to Google Drive as PDF (or select notebooks › Export › PDF), download that folder from Drive as a .zip, then import it.
- .goodnotes files can't be read outside GoodNotes; Greenbound tells you to export those as PDF. Handwriting from GoodNotes arrives as part of the page, not as editable ink.

**Known gaps**
- Pencil feel and Google Drive sign-in still need testing on a real iPad.
- The new Home "Next lesson" card and the slimmer notebook toolbar are designed but not built yet.

## What's in beta 0.2

- **Home**: widgets you arrange yourself.
  - Today, This week, Unit progress, To do, Recent notes, Units and Up next.
  - Tap Edit, or press and hold a widget, to add, remove, resize (small, medium, large) or drag widgets into a new order.
  - The + button captures a note, photo or scan, sketch, recording or dictation.
- **Notes**:
  - Notebooks, #tags, pins, and templates (meeting notes, lesson reflection, observation, daily journal, project brief, or your own).
  - Markdown shortcuts as you type: `#` heading, `-` list, `[]` checklist, `>` quote, ```` ``` ```` code, `**bold**`, `==highlight==`, `` `code` ``.
  - Tables, links to other notes with `[[Title]]` and a Linked from list, attachments (photos, camera scans, PDFs and files, audio recordings, Pencil sketches), dictation.
  - Note locking: AES-256, with a passcode-derived key that never leaves memory.
- **Board**: an infinite whiteboard.
  - Apple Pencil ink is smooth and sharp at any zoom, with pressure.
  - Tap the active pen or highlighter for color, thickness, stability and pressure. Settings › Apple Pencil chooses whether a finger draws or only Pencil.
  - Select a card and drag its corner to resize it.
  - Pan with a finger, pinch or ⌘-scroll to zoom, Fit.
  - Apple Pencil ink with palm rejection, sticky notes, cards, photos on the board.
  - Lasso select, then move, duplicate or delete; tap a stroke to select it. Undo and redo.
- **Plan, Lesson, Pacing, Slides**, as in 0.1. Slides now swipe.
- **Search** (⌘K): titles, text, words inside photos and scans, stickies, lessons, and #tags.
- **Recently deleted**: notes, notebooks and units wait 30 days and can be restored.
- **Version history**: every 10 minutes, under the cloud icon.
- **Export**: everything as Markdown + HTML + attachments in one zip, single notes as Markdown, PDFs via print, and full `.greenbound` backups.
- **Motion**: views slide in the direction you move through the tabs. Dialogs, menus and popovers spring in. With Reduce Motion (in Greenbound or iPadOS), everything dissolves instead.
- **Gestures**:
  - Swipe a note left for Pin and Delete; swipe all the way to delete. Recently deleted rows swipe to Restore or Delete.
  - Press and hold (or right-click) a note, a Home card, a unit or anything on the board for its menu. Delete is always last, in red, with Undo.
  - Pinch and two-finger pan on the board, swipe between slides.
- **Calendar import**:
  - Import an .ics file from Google Calendar, Outlook, Apple Calendar or a district site (Home › Up next, Pacing › Import, or the Calendar button).
  - Events appear in Up next and on Pacing days; repeating events are included.
  - School closings are ticked automatically and become no-school days in every unit, including new ones.
- **Every screen size**:
  - iPad landscape and desktop: sidebars sit beside the page.
  - iPad portrait: sidebars slide over the page, and connected apps share one button.
  - Phones: a tab bar (Home, Notes, Board, Plan, More), Notes shows the list or the note, and dialogs open as sheets from the bottom.
  - Layout follows the app's own width, so iPad Split View and Slide Over get the right layout too.
- **Keyboard**: ⌘N new note, ⌘K search, ⌘1–7 views, ⌘Z / ⇧⌘Z undo and redo, ⌘↩ saves a quick capture.

Text recognition (OCR) for photos runs on the iPad with Tesseract, which downloads the first time it's needed, so it needs internet once. iPadOS Live Text also works on any photo: touch and hold the text.

## Needs a server or the native app (planned)

- Cross-device sync, real-time co-editing, view-only links, 2FA, and end-to-end encrypted sync: these need a sync service. Google Drive sync is next.
- Home Screen and Lock Screen widgets, and Face ID for locked notes, need the native app.
- Recognizing handwriting in ink.

## Run it on a computer

```
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs dist/
```

## Put it on your iPad (GitHub Pages)

Every push to `main` builds the app and publishes it with GitHub Actions (`.github/workflows/pages.yml`).

1. The first time only: in the repository, go to Settings › Pages and set Source to **GitHub Actions**.
2. Open https://mmacwana-x.github.io/Greenbound/ in Safari on the iPad and tap Share › Add to Home Screen.
3. Open Greenbound from the Home Screen. It runs full screen and keeps working offline.

## Turn on Claude

The API key lives on a tiny server, never in the app. Follow the steps at the top of `server/claude-worker.js` (Cloudflare Workers, free tier). Then paste the worker's address into Settings › Claude and tap Test.

What Claude receives is only the open lesson, note or unit plan, and only when you ask. Drafts change nothing until you tap Add, and Add can be undone.

## Privacy

Greenbound has no account and no analytics. Data stays in the iPad's storage unless you email, export or ask Claude something. Keep student names and grades out of plans. The app is designed so it never needs them.

## Code map

- `src/store.js`: state, saving, undo and versions
- `src/covers.js`: unit cover art, generated by `scripts/covers.py`
- `src/theme.js`: palettes and automatic contrast
- `src/shell.jsx`: header, sidebar, details panel, Claude and popovers
- `src/modals.jsx`: settings, search, share, standards, history and units
- `src/views/`: one file per view
- `public/sw.js`: offline cache
