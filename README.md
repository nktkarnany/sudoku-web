# Web Sudoku

A daily Sudoku for the browser. Plain HTML, CSS and JavaScript modules: no
framework, no build step, no dependencies.

## Run it

```bash
python3 -m http.server 8080    # or: npm start
```

Then open http://localhost:8080. (Opening `index.html` as a file does not work,
because browsers block ES modules on `file://`.)

## Test it

```bash
npm test                       # runs node --test, needs Node 18+
```

## Features

- Four tabs: Today (daily puzzle, quick game), Practice, Journey (calendar of
  every daily puzzle, replay past days, personal bests) and Me (stats, settings, help).
- Daily puzzle seeded from the local date (Medium), plus Easy/Medium/Hard practice.
- Two ways to enter digits: cell first, or tap/hold a digit to lock it and tap cells.
- Notes, undo, erase, 3 hints, mistake limit (can be turned off in Settings).
- Solved screen replays your solve as a heatmap of the order you filled cells.
- Row, column, box and same-digit highlights; conflicts shown with colour and underline.
- Keyboard: arrows move, 1–9 enter, Backspace/Delete/0 erase, N toggles notes, Ctrl/Cmd+Z undoes.
- Timer that pauses when the tab is hidden; progress saved after every move.
- Best times, a calendar of solved dailies and a shareable result line that never reveals digits.
- Responsive down to 360 px, dark mode, reduced motion, screen-reader labels.
- Add to Home Screen on iPhone or Android: app icon and full-screen play (`manifest.webmanifest`, `icons/`).
- Works offline: `sw.js` saves every file on the device after the first visit.
  Fonts are self-hosted IBM Plex Sans (`fonts/`, SIL Open Font License).

## Files

| Path | Contents |
|---|---|
| `index.html`, `style.css` | The page and its styles |
| `js/game.js` | Game state and rules (no DOM, unit-tested) |
| `js/main.js` | Connects the page to the rules: rendering, input, timer, dialogs |
| `js/storage.js` | localStorage wrapper that falls back to memory |
| `sw.js` | Service worker: offline file list and cache |
| `fonts/` | IBM Plex Sans woff2 files and their licence |
| `logic/sudoku.mjs` | Seeded generator and solver |
| `test/` | `node --test` suites for the generator, game rules and offline file list |
| `PLAN.md` | Implementation plan |
| `BUILD-NOTES.md` | Original spec: state model, interactions, accessibility, acceptance criteria |
| `wireframes/` | Screens as PNG and static HTML |
| `design-source/` | Design canvas source files |

## Notes
- Difficulty is set by clue count only (38 / 32 / 26), not graded by technique.
- Changing `logic/sudoku.mjs` changes daily puzzles; bump `GENERATOR_VERSION` in `js/game.js` when you do.
- The solution lives in the browser, so stats are for fun, not a trusted leaderboard.
- On every release, bump `VERSION` in `sw.js` and the matching `?v=` numbers in
  `index.html` (and in `sw.js` FILES). Installed copies then fetch the new files and
  switch over when no game is in progress. `npm test` fails if they disagree or if a
  file the page loads is missing from the offline list.
