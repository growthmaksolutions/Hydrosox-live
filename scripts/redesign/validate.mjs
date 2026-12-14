/**
 * Checks every templates/*.json and sections/*-group.json against the
 * {% schema %} of the sections they use — the errors Shopify would otherwise
 * only report on push:
 *
 *   - section file missing, block type not in schema
 *   - setting id not in schema (silently dropped by Shopify)
 *   - select value not among options, checkbox not boolean, range out of bounds
 *   - url setting with a default (only certain values allowed)
 *   - more blocks than max_blocks (default 50)
 *
 *   node scripts/redesign/validate.mjs
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const problems = [];
const schemas = new Map();

function schemaOf(type) {
  if (schemas.has(type)) return schemas.get(type);
  const file = join(root, "sections", `${type}.liquid`);
  if (!existsSync(file)) return schemas.set(type, null).get(type);
  const src = readFileSync(file, "utf8");
  const m = src.match(/{%-?\s*schema\s*-?%}([\s\S]*?){%-?\s*endschema\s*-?%}/);
  let json = null;
  try {
    json = m ? JSON.parse(m[1]) : {};
  } catch (e) {
    problems.push(`sections/${type}.liquid: schema is not valid JSON (${e.message})`);
  }
  return schemas.set(type, json).get(type);
}

function parse(file) {
  const t = readFileSync(file, "utf8");
  const start = t.trimStart().startsWith("{") ? 0 : t.indexOf("\n{");
  return JSON.parse(t.slice(start));
}

function checkSettings(where, defs, values) {
  const byId = new Map((defs || []).filter((d) => d.id).map((d) => [d.id, d]));
  for (const [id, value] of Object.entries(values || {})) {
    const def = byId.get(id);
    if (!def) {
      problems.push(`${where}: unknown setting "${id}"`);
      continue;
    }
    if (def.type === "select" || def.type === "radio") {
      if (!def.options.some((o) => o.value === value)) problems.push(`${where}: "${id}" = ${JSON.stringify(value)} not an option`);
    }
    if (def.type === "checkbox" && typeof value !== "boolean") problems.push(`${where}: "${id}" must be boolean`);
    if (def.type === "range" && (value < def.min || value > def.max)) problems.push(`${where}: "${id}" = ${value} outside ${def.min}–${def.max}`);
    if (def.type === "number" && value !== null && typeof value !== "number") problems.push(`${where}: "${id}" must be a number`);
  }
}

// Schema-level checks, every section file.
for (const f of readdirSync(join(root, "sections")).filter((f) => f.endsWith(".liquid"))) {
  const type = f.replace(/\.liquid$/, "");
  const s = schemaOf(type);
  if (!s) continue;
  const all = [...(s.settings || []), ...(s.blocks || []).flatMap((b) => b.settings || [])];
  for (const d of all) {
    if (d.type === "url" && d.default !== undefined && !["/collections", "/collections/all"].includes(d.default))
      problems.push(`sections/${f}: url setting "${d.id}" has default ${JSON.stringify(d.default)}`);
  }
}

const files = [
  ...readdirSync(join(root, "templates"))
    .filter((f) => f.endsWith(".json"))
    .map((f) => join("templates", f)),
  ...readdirSync(join(root, "sections"))
    .filter((f) => f.endsWith(".json"))
    .map((f) => join("sections", f)),
];

for (const rel of files) {
  let json;
  try {
    json = parse(join(root, rel));
  } catch (e) {
    problems.push(`${rel}: invalid JSON (${e.message})`);
    continue;
  }
  for (const id of json.order || []) if (!json.sections?.[id]) problems.push(`${rel}: order names missing section "${id}"`);
  for (const [id, section] of Object.entries(json.sections || {})) {
    const where = `${rel} › ${id} (${section.type})`;
    const s = schemaOf(section.type);
    if (s === null) {
      problems.push(`${where}: no sections/${section.type}.liquid`);
      continue;
    }
    checkSettings(where, s.settings, section.settings);
    const blockDefs = new Map((s.blocks || []).map((b) => [b.type, b]));
    const blockIds = Object.keys(section.blocks || {});
    const max = s.max_blocks ?? 50;
    if (blockIds.length > max) problems.push(`${where}: ${blockIds.length} blocks > max_blocks ${max}`);
    for (const bid of section.block_order || []) if (!section.blocks?.[bid]) problems.push(`${where}: block_order names missing block "${bid}"`);
    for (const [bid, block] of Object.entries(section.blocks || {})) {
      const def = blockDefs.get(block.type) || blockDefs.get("@app");
      if (!def) {
        problems.push(`${where} › ${bid}: block type "${block.type}" not in schema`);
        continue;
      }
      if (def.type !== "@app") checkSettings(`${where} › ${bid}`, def.settings, block.settings);
    }
  }
}

if (problems.length) {
  console.log(problems.join("\n"));
  console.log(`\n${problems.length} problem(s)`);
  process.exitCode = 1;
} else {
  console.log(`OK — ${files.length} JSON files checked`);
}
