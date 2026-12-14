/**
 * Moves the live-only templates that used the retired "home" sections onto
 * the redesign's sections, keeping each page's own copy:
 *
 *   page.waterproof-socks  hero-split → home-hero, construction-layers →
 *                          home-construction, honest-limits → home-limitations,
 *                          comparison-table → home-comparison, buy-widget →
 *                          buy-block
 *   page.warranty          buy-widget → buy-block
 *   (any other template)   a disabled buy-widget → buy-block, still disabled
 *
 * Idempotent: sections already converted are left alone.
 *
 *   node scripts/redesign/gen-legacy.mjs
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { site } from "./load-content.mjs";
import { buyBlockBlocks, buyBlockSettings } from "./gen-home.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const { routes, cta, anchors } = site;

function read(rel) {
  const t = readFileSync(join(root, rel), "utf8");
  const i = t.trimStart().startsWith("{") ? 0 : t.indexOf("\n{");
  return { head: t.slice(0, i), json: JSON.parse(t.slice(i)) };
}
function save(rel, { head, json }) {
  writeFileSync(join(root, rel), (head ? head.replace(/\s*$/, "\n") : "") + JSON.stringify(json, null, 2) + "\n");
  console.log("wrote", rel);
}

const text = (html = "") =>
  html
    .replace(/<\/p>\s*<p>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .trim();

function blockList(section, type) {
  return (section.block_order || Object.keys(section.blocks || {}))
    .map((id) => section.blocks[id])
    .filter((b) => b && (!type || b.type === type));
}

function toBlocks(prefix, items, type) {
  const blocks = {};
  const block_order = [];
  items.forEach((settings, i) => {
    blocks[`${prefix}${i + 1}`] = { type, settings };
    block_order.push(`${prefix}${i + 1}`);
  });
  return { blocks, block_order };
}

/** A buy-widget → the redesign's buy block. `faq` is where "Delivery and sizing" points on this page. */
function buyBlock(old, faq) {
  return {
    type: "buy-block",
    ...(old.disabled ? { disabled: true } : {}),
    settings: { ...buyBlockSettings },
    ...buyBlockBlocks({
      links: [
        { label: "Full product details", url: routes.product },
        { label: "How it is built", url: anchors.construction },
        { label: "Delivery and sizing", url: faq },
      ],
    }),
  };
}

for (const file of readdirSync(join(root, "templates")).filter((f) => f.endsWith(".json"))) {
  const rel = join("templates", file);
  const doc = read(rel);
  const { sections } = doc.json;
  let changed = false;
  const hasFaq = Object.values(sections).some((s) => s.type === "faq-accordion" && !s.disabled);

  for (const [id, s] of Object.entries(sections)) {
    if (s.type === "buy-widget") {
      sections[id] = buyBlock(s, hasFaq ? "#faq" : routes.faq);
      changed = true;
    }
  }

  if (file === "page.waterproof-socks.json") {
    const hero = sections.hero;
    if (hero?.type === "hero-split") {
      const [line1, ...rest] = hero.settings.heading.split("\n");
      sections.hero = {
        type: "home-hero",
        settings: {
          eyebrow: hero.settings.eyebrow,
          heading_line_1: line1.trim(),
          heading_line_2: rest.join(" ").trim(),
          body: text(hero.settings.body),
          cta_label: cta.primary,
          cta_link: "#buy",
          secondary_label: hero.settings.link_label,
          secondary_link: hero.settings.link_url,
          image_alt:
            "Four HydroSox colourways shown together — black with grey, white, black with navy, and plain black — each with a woven HydroSox label at the cuff.",
        },
        ...toBlocks(
          "spec",
          blockList(hero, "spec").map((b) => ({ label: b.settings.label, value: b.settings.value })),
          "spec",
        ),
      };
      // The proof line under the hero CTA, as on the homepage.
      const proof = toBlocks("proof", site.proofFacts.map((t) => ({ text: t })), "proof");
      Object.assign(sections.hero.blocks, proof.blocks);
      sections.hero.block_order = [...proof.block_order, ...sections.hero.block_order];
    }

    const mech = sections.mechanism;
    if (mech?.type === "construction-layers") {
      const layers = blockList(mech, "layer");
      const link = blockList(mech, "link")[0];
      sections.mechanism = {
        type: "home-construction",
        settings: {
          anchor: mech.settings.anchor_id || "mechanism",
          heading: mech.settings.heading,
          standfirst: text(mech.settings.lede),
          link_label: link?.settings.label ?? "More on how they’re made",
          link_url: link?.settings.link ?? routes.technology,
          frame_prefix: "construction-",
          frame_count: site.constructionSequence.frameCount,
        },
        // Same three layers as the homepage, so the scroll ranges are the redesign's.
        ...toBlocks(
          "layer",
          layers.map((b, i) => ({
            index: String(i + 1).padStart(2, "0"),
            name: b.settings.heading,
            role: b.settings.role,
            detail: text(b.settings.body),
            from: String(site.construction[i]?.at[0] ?? i / layers.length),
            to: String(site.construction[i]?.at[1] ?? (i + 1) / layers.length),
          })),
          "layer",
        ),
      };
    }

    const limits = sections.limits;
    if (limits?.type === "honest-limits") {
      sections.limits = {
        type: "home-limitations",
        settings: {
          anchor: limits.settings.anchor_id || "limits",
          eyebrow: limits.settings.eyebrow,
          heading: limits.settings.heading,
          body: text(limits.settings.lede),
          cta_label: cta.primary,
          cta_link: "#buy",
          secondary_label: limits.settings.link_label,
          secondary_link: limits.settings.link_url,
        },
        ...toBlocks(
          "limit",
          blockList(limits, "limit").map((b) => ({
            claim: b.settings.heading,
            detail: text(b.settings.body),
            fix: "",
          })),
          "limit",
        ),
      };
    }

    const alt = sections.alternatives;
    if (alt?.type === "comparison-table") {
      sections.alternatives = {
        type: "home-comparison",
        settings: {
          anchor: alt.settings.anchor_id || "alternatives",
          eyebrow: alt.settings.eyebrow,
          heading: alt.settings.heading,
          standfirst: text(alt.settings.lede),
          axis_label: alt.settings.col_criterion,
          us_label: alt.settings.col_ours,
          against: alt.settings.col_theirs,
          cta_label: cta.primary,
          cta_link: "#buy",
        },
        ...toBlocks(
          "row",
          blockList(alt, "criterion").map((b) => ({
            axis: b.settings.label,
            hydrosox: b.settings.ours_value,
            note: b.settings.ours_note ?? "",
            typical: b.settings.theirs_value,
          })),
          "row",
        ),
      };
    }
    changed = true;
  }

  if (changed) save(rel, doc);
}
