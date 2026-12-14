/**
 * Writes snippets/icon.liquid from lucide-react's own icon sources, so the
 * theme draws exactly the glyphs the redesign does. Re-run after adding a name.
 *
 *   node scripts/redesign/build-icons.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const icons = join(root, "hydrosox-redesign", "node_modules", "lucide-react", "dist", "esm", "icons");

const names = [
  "arrow-right",
  "arrow-up-right",
  "book",
  "check",
  "chevron-down",
  "chevron-right",
  "compass",
  "droplet",
  "layers",
  "mail",
  "menu",
  "minus",
  "moon",
  "pause",
  "phone",
  "play",
  "plus",
  "ruler",
  "search",
  "shopping-bag",
  "star",
  "truck",
  "x",
];

let cases = "";
for (const name of names) {
  const src = readFileSync(join(icons, `${name}.mjs`), "utf8");
  const match = src.match(/const __iconNode = (\[[\s\S]*?\]);\n/);
  if (!match) throw new Error(`No icon node in ${name}`);
  const nodes = JSON.parse(
    match[1]
      .replace(/(\w+):/g, '"$1":')
      .replace(/'/g, '"')
      .replace(/,(\s*[\]}])/g, "$1"),
  );
  const inner = nodes
    .map(([tag, attrs]) => {
      const a = Object.entries(attrs)
        .filter(([k]) => k !== "key")
        .map(([k, v]) => `${k}="${v}"`)
        .join(" ");
      return `<${tag} ${a}/>`;
    })
    .join("");
  cases += `    {%- when '${name}' -%}${inner}\n`;
}

const out = `{%- comment -%}
  Lucide icons (ISC licence), generated from lucide-react by
  scripts/redesign/build-icons.mjs so the theme draws the same glyphs as the
  redesign. Functional icons only (DESIGN.md §2). Do not edit by hand.

    {% render 'icon', name: 'check', class: 'size-3.5 text-blue', stroke: 2.5 %}

  stroke defaults to 2, Lucide's own default. Always aria-hidden: an icon is
  never the only label for anything in this theme.
{%- endcomment -%}
{%- assign sw = stroke | default: 2 -%}
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="{{ sw }}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" class="{{ class }}">
  {%- case name -%}
${cases}  {%- endcase -%}
</svg>
`;

writeFileSync(join(root, "snippets", "icon.liquid"), out);
console.log(`icon.liquid: ${names.length} icons`);
