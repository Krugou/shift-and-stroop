# Shift & Stroop

A fast browser trainer for executive function, in English and Finnish.

**Play: https://krugou.github.io/shift-and-stroop/**

- **Stroop Shift**: colour words in mismatched ink. The bar at the top says whether to answer the INK (solid) or the WORD (dashed).
- **Rule-Flip Drill**: a number inside a shape. `◆` means answer the shape, `#` means answer odd or even.

Answer with `1`–`4`, `A` `S` `D` `F`, or the on-screen buttons. `Esc` pauses and `M` mutes.

Switch cost is the median reaction time on rule-change trials minus that on rule-repeat trials, counting correct answers only. History stays in your browser.

## Development

```sh
npm install
npm run dev
npm test
npm run build
```

Every push to `main` deploys to GitHub Pages.
