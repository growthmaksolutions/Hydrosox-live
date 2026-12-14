# Redesign port: tooling

The theme is a port of the Next.js redesign (`hydrosox-redesign/`, git-ignored).
Sections use the redesign's Tailwind classes directly; `tailwind/hs.css` holds
its `globals.css` verbatim and compiles to `assets/hs.css`.

```sh
npm install
npm run build:css      # after editing any .liquid / assets/*.js class names
npm run watch:css
```

## Content generators

These write templates from the redesign's own content (`src/lib/site.ts`,
`content-pages.ts`), loaded by `load-content.mjs`. Re-running them **overwrites
edits made in the theme editor** for the files they write, so pull first.

| Script | Writes |
| --- | --- |
| `gen-home.mjs` | `templates/index.json`, `sections/header-group.json`, `sections/footer-group.json` |
| `gen-product.mjs` | `templates/product.json` |
| `gen-activity.mjs` | `templates/page.{hiking,walking,running-and-trail,cycling-and-commuting,all-day-in-boots}.json` |
| `gen-content.mjs` | `templates/page.{technology,size-guide,care-and-washing,about,partner-with-us,wudu-socks}.json`, `404.json` |
| `gen-legacy.mjs` | moves live-only templates off retired sections (idempotent) |

`page.hiking-and-walking.json` is a copy of `page.hiking.json` so the old URL
shows the new page until it is redirected.

## Helpers

- `validate.mjs`: checks every template / section-group JSON against the
  section schemas (unknown settings, block types, select values, url defaults).
- `btn.mjs <variant> <size> "<extra>"`: prints the redesign's `buttonVariants`
  merged with extra classes through tailwind-merge. Use it whenever extra
  classes conflict with the variant's (Liquid can't merge them).
- `build-icons.mjs`: regenerates `snippets/icon.liquid` from lucide-react; add
  names to its list.

## Gotchas

- `cn()` in the redesign drops conflicting utilities (e.g. `lg:py-6` removes
  `lg:pt-6 lg:pb-5`). In Liquid, write the already-merged string.
- Classes toggled from JS must appear literally in `assets/*.js` (Tailwind scans
  them), or use `data-*` variants and toggle the attribute instead.
- The reference build renders in the system font (its `--font-inter` is set on
  `<body>` but `--font-sans` resolves at `:root`). The theme uses Inter, as
  DESIGN.md specifies.
