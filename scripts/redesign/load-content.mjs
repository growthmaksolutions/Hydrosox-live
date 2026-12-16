/**
 * Loads the redesign's content modules (src/lib/*.ts) so the template
 * generators read the same strings the Next.js site renders — no retyping.
 *
 * Node runs TypeScript directly (type stripping), but the files import each
 * other through the "@/lib/x" path alias, which Node does not know. They are
 * copied to a temp folder with the alias rewritten, then imported.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const lib = join(root, "hydrosox-redesign", "src", "lib");
const out = join(tmpdir(), `hs-redesign-lib-${process.pid}`);
mkdirSync(out, { recursive: true });

/*
 * Where the redesign's URLs differ from the live store's. The redesign
 * assumed Shopify policy URLs for cookies and accessibility and a warranty
 * page; the store has these as pages, and no warranty page (statutory rights
 * only), so fault questions go to returns. Checked against hydrosox.com on
 * 2026-12-14 — every other internal link resolves.
 */
const LIVE = [
  ['"/policies/cookie-policy"', '"/pages/cookie-policy"'],
  ['"/policies/accessibility"', '"/pages/accessibility"'],
  ['"/pages/warranty"', '"/pages/returns-and-refunds"'],
  ['label: "The warranty page"', 'label: "Returns and faults"'],
  ["The warranty page draws the line honestly.", "The returns page draws the line honestly."],
  /*
   * "Wudu" is the store's spelling (client, 2026-12-16). The redesign's copy
   * slipped into "wudhu" in four reader-facing places. The ruling's published
   * title, "Wiping over Durable Wudhu Socks", is a citation and stays as
   * written; the schema's alternateName keeps the variant for search.
   */
  ["Durable Wudhu Socks", "\u0000TITLE\u0000"],
  ["wudhu", "wudu"],
  ["Wudhu", "Wudu"],
  ["\u0000TITLE\u0000", "Durable Wudhu Socks"],
];

for (const file of readdirSync(lib).filter((f) => f.endsWith(".ts"))) {
  let src = readFileSync(join(lib, file), "utf8")
    .replace(/from "@\/lib\/([\w-]+)"/g, 'from "./$1.ts"')
    .replace(/from "\.\/([\w-]+)"/g, 'from "./$1.ts"');
  for (const [from, to] of LIVE) src = src.split(from).join(to);
  writeFileSync(join(out, file), src);
}

process.env.NEXT_PUBLIC_SITE_URL ??= "https://hydrosox.com";

export const site = await import(pathToFileURL(join(out, "site.ts")).href);
export const contentPages = await import(pathToFileURL(join(out, "content-pages.ts")).href);
export const pages = await import(pathToFileURL(join(out, "pages.ts")).href);
