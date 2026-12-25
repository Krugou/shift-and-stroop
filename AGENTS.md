# Agent instructions

## Delivery (required)

- **Always push all completed changes directly to the `main` branch.** Do not leave finished work on a feature branch or uncommitted.
- **Ensure changes build cleanly and deploy automatically to GitHub Pages.** Before pushing, run `npm test` and `npm run build`; both must pass. After pushing, confirm the "Deploy to GitHub Pages" workflow succeeds (`gh run watch`) and fix it straight away if it does not.

## Project

Vite + TypeScript with no runtime dependencies.

- `src/engine.ts`: trial generation and scoring, free of DOM code. Tested in `src/engine.test.ts`.
- `src/main.ts`: screens, game loop and input.
- `src/visuals.ts`: icons, motion and result charts. All motion respects reduced-motion settings.
- `src/i18n.ts`: all user-facing text, in English and Finnish. Add every new string to both languages.
- `src/storage.ts`, `src/audio.ts`: `localStorage` and Web Audio.

Keep the Vite `base` relative (`./`) so the site works under the repository path.
The rule cue must never use hue: it would interfere with the colour being judged.
