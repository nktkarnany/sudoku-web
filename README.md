# Web Sudoku

Wireframes, build notes and puzzle logic for a browser Sudoku.

| Path | Contents |
|---|---|
| `PLAN.md` | Implementation plan and milestones |
| `BUILD-NOTES.md` | Stack choice, components, state model, logic, interactions, accessibility, acceptance criteria |
| `wireframes/png/` | One image per screen or spec sheet |
| `wireframes/html/` | The same screens as static HTML you can open in a browser |
| `logic/sudoku.mjs` | Seeded generator and solver (plain JavaScript) |
| `logic/sudoku.test.mjs` | Smoke script: run `node sudoku.test.mjs` inside `logic/` |
| `design-source/` | Design canvas source files (they need the canvas editor to render) |

Screens: `Main` (desktop game), `Home`, `Game`, `Pause`, `Win` (mobile).
Spec sheets: `Board`, `States`, `Handoff`.

## Using the generator

```js
import { generate } from './sudoku.mjs'
const { puzzle, solution } = generate(20261130, 32) // date seed, target clues
```

## Notes
- The HTML wireframes have fixed sizes and are not responsive. Only a few navigation links work.
- HTML wireframes load IBM Plex from Google Fonts, so offline they use a fallback font.
- Difficulty is not graded: the generator only targets a clue count.
- The first thing to build next is the playable game screen.
