# Implementation plan

This plan turns the wireframes and `BUILD-NOTES.md` into a playable web Sudoku.
It follows the build order in the notes and picks the recommended stack.

## Decisions

- **Stack:** Nuxt 3 + Vue SFCs + plain CSS (no UI kit). TypeScript in the app;
  the generator stays plain JS in `logic/` so it can still run under bare Node.
- **Rendering:** DOM, not canvas. A CSS grid of 81 `<button>`s, sized with
  `min(580px, 100vw - 32px)` so it fits at 360 px.
- **Static output:** `nuxi generate` → host on GitHub Pages (or Netlify). No server needed.
- **Tests:** Vitest for logic and the game composable; Playwright for one
  keyboard-only and one touch-only full game.
- **Difficulty (v1):** clue count only — Easy 38, Medium 32, Hard 26. Technique
  grading is a later milestone.
- **Daily puzzle stability:** store a `GENERATOR_VERSION` constant inside the
  saved game id (`daily-v1-2026-11-30`) so a future generator change never
  corrupts a saved game.

## Project layout

```
app.vue
pages/
  index.vue            Home (mobile) / redirect to /daily on desktop
  daily.vue            today's puzzle
  practice.vue         random seed + difficulty picker
  stats.vue            streak, best times, games played
  settings.vue         mistake limit on/off, highlight options, theme
components/
  SudokuBoard.vue      grid, roving tabindex, keyboard handling
  SudokuCell.vue       one cell: given / entry / notes / states
  NumberPad.vue        1–9 with remaining counts, disabled when complete
  ToolBar.vue          Undo, Erase, Notes, Hint (n)
  StatusBar.vue        difficulty, mistakes x/3, timer, pause button
  PauseDialog.vue      covers board, focus trap
  ResultPanel.vue      win / fail, time, share text, next puzzle
composables/
  useSudoku.ts         game state + actions (pure-ish, testable)
  useTimer.ts          rAF/interval timer, pauses on visibilitychange
  useStorage.ts        safe localStorage wrapper (try/catch, in-memory fallback)
  useStats.ts          streak + history
logic/
  sudoku.mjs           existing generator/solver (keep as-is)
  sudoku.test.mjs      existing smoke script → port into Vitest
workers/
  generate.worker.ts   only if generation is measurably slow (currently ~20 ms)
```

## Milestones

### 1. Scaffold + logic tests
- `npx nuxi init` into this folder, keep existing files.
- Port `logic/sudoku.test.mjs` to Vitest: uniqueness, determinism per seed,
  solution validity, clue count, across ~50 seeds.
- Add `box(i)`, `row(i)`, `col(i)` helpers and a `conflicts(values)` function.
- **Done when:** `npm test` is green, `npm run dev` shows a blank page.

### 2. Board and input
- `useSudoku(puzzle, solution)` with `select`, `move(dir)`, `input(d)`, `erase()`.
- `SudokuBoard` renders 9 `role="row"` wrappers × 9 `role="gridcell"` buttons.
- Highlights: selected cell, its row/col/box, same digit elsewhere, conflicts.
- Keyboard: arrows (stop at edges), 1–9, Backspace/Delete/0.
- Number pad with remaining counts; disable a digit once 9 are placed correctly.
- **Done when:** a puzzle can be finished by mouse or keyboard and is detected solved.

### 3. Notes, undo, mistakes, hints
- Notes as 81 bitmasks; `N` and the Notes button toggle mode.
- Placing a correct digit clears that note from all 20 peers, in the same undo group.
- History is a stack of change groups `{ i, value, notes }[]`; Ctrl/Cmd+Z pops one.
- Wrong digit: show error state, `mistakes++` (undo never refunds). 3 → `failed`
  unless the setting is off.
- Hint: fill selected empty/wrong cell, else first empty; `hintsLeft--`.
- **Done when:** composable unit tests cover each row of the interaction table.

### 4. Timer, saving, daily seed
- Timer starts on first input, pauses on `visibilitychange` and on Pause.
- Daily seed = local date as `YYYYMMDD`; id includes generator version.
- Save the whole `Game` object to localStorage after every action (debounced
  ~200 ms for the timer); restore on load.
- Stats: streak increments once per solved daily, resets after a missed day.
- **Done when:** reload restores values, notes, timer, mistakes; same date →
  same puzzle.

### 5. Screens: header, pause, result, share
- Header nav (Daily / Practice / Stats / Settings); collapses to a menu < 640 px.
- Layout: board beside controls ≥ 1024 px, stacked below.
- `PauseDialog` hides the board. `ResultPanel` shows time, mistakes, hints and a
  "Copy result" share string (e.g. `Sudoku 2026-11-30 · 04:12 · 1 mistake`).
- Mobile Home/Game/Pause/Win screens follow `wireframes/png/*`.

### 6. Accessibility and polish
- Roving tabindex: one tab stop for the grid.
- Cell `aria-label`: "Row 2, column 2, 5, conflict" / "…, empty, notes 1 3 9".
- Polite live region for mistakes and completion.
- Dialogs trap focus and restore it; `prefers-reduced-motion` respected.
- Dark mode via CSS custom properties.
- Playwright: full keyboard-only game, full touch-only game at 360×740, no
  horizontal scroll check.

### 7. Deploy
- GitHub Actions: test on push; `nuxi generate` → GitHub Pages on `main`.

## Later (out of scope for v1)
- Technique-based difficulty grading (singles, pairs, X-wing…).
- Pre-generated daily JSON so puzzles never change with code.
- Server-checked leaderboard.
- PWA/offline install.

## Acceptance criteria (from build notes)
- Every generated puzzle has exactly one solution.
- Same date + generator version → same puzzle.
- Full game playable keyboard-only and touch-only.
- No horizontal scroll at 360 px.
- Reload restores values, notes, timer and mistakes.
