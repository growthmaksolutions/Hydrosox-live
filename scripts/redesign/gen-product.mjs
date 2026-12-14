/**
 * Writes templates/product.json — the redesign's product page
 * (src/app/products/hydrosox-waterproof-socks/page.tsx) — from the redesign's
 * own content (src/lib/site.ts) plus the strings its product components
 * hardcode.
 *
 *   node scripts/redesign/gen-product.mjs
 *
 * Section order follows page.tsx: Breadcrumb → ProductPurchase → (ProofStrip,
 * gated: renders nothing) → ProductDetails → Specification → ProductColours →
 * ProductSizing → ProductAfterYouBuy → ProductCrossLinks → Faq (productFaqs)
 * → ProductReviews.
 *
 * Re-running overwrites anything changed in the theme editor for this file —
 * the Shopify GitHub sync commits editor changes back, so pull first.
 */
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { site } from "./load-content.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const HEADER = `/*
 * ------------------------------------------------------------
 * IMPORTANT: The contents of this file are auto-generated.
 *
 * This file may be updated by the Shopify admin theme editor
 * or related systems. Please exercise caution as any changes
 * made to this file may be overwritten.
 * ------------------------------------------------------------
 */
`;

function write(rel, data) {
  writeFileSync(join(root, rel), HEADER + JSON.stringify(data, null, 2) + "\n");
  console.log("wrote", rel);
}

/** Turn a list into Shopify's { blocks, block_order } with stable ids. */
function blocks(prefix, items, type, toSettings) {
  const out = {};
  const order = [];
  items.forEach((item, i) => {
    const id = `${prefix}${i + 1}`;
    out[id] = { type, settings: toSettings(item, i) };
    order.push(id);
  });
  return { blocks: out, block_order: order };
}

function merge(...parts) {
  const b = {};
  const o = [];
  for (const p of parts) {
    Object.assign(b, p.blocks);
    o.push(...p.block_order);
  }
  return { blocks: b, block_order: o };
}

/** "/assets/activities/hiking/01.webp" → "activity-hiking-01.webp" (flat theme asset names). */
function asset(src) {
  const rel = src.replace(/^\/assets\//, "");
  if (rel.startsWith("activities/")) return "activity-" + rel.slice("activities/".length).replace("/", "-");
  if (rel.startsWith("product/")) return "product-" + rel.slice("product/".length);
  if (rel.startsWith("wet/")) return "wet-" + rel.slice("wet/".length);
  if (rel.startsWith("construction/")) return "construction-" + rel.slice("construction/".length);
  return rel;
}

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const rich = (text) => `<p>${esc(text)}</p>`;

const {
  product,
  productDetails,
  productSpecs,
  colourNotes,
  colourways,
  sizingNotes,
  afterYouBuy,
  productFaqs,
  heroSpecs,
  trustRow,
  quantityBadges,
  pricing,
  sizes,
  sizeGuidance,
  deliveryRule,
  cta,
  anchors,
  routes,
  activities,
  proofFacts,
  wetReel,
} = site;

const clip = wetReel.find((c) => c.id === "running") ?? wetReel[0];

const sections = {};
const order = [];
const add = (id, section) => {
  sections[id] = section;
  order.push(id);
};

/* 2.3 ------------------------------------------------------- breadcrumb -- */
add("breadcrumb", {
  type: "product-breadcrumb",
  settings: { home_label: "Home", current_label: "" },
});

/* 2.4 - 2.9 ---------------------------------------------------- purchase -- */
const photos = product.gallery.filter((shot) => shot.kind === "photo");
const diagrams = product.gallery.filter((shot) => shot.kind === "diagram");

add("main", {
  type: "product-main",
  ...merge(
    blocks("photo_", photos, "photo", (shot) => ({
      image_fallback: asset(shot.src),
      alt: shot.alt,
      caption: shot.caption,
    })),
    blocks("colour_", colourways, "colour", (c) => ({ value: c.name, swatch: c.swatch, accent: c.accent })),
    blocks("size_", sizes, "size", (s) => ({ value: s.label, sublabel: s.sub, foot: s.foot })),
    blocks("tier_", pricing.tiers, "tier", (t) => ({
      label: t.label,
      quantity: t.qty,
      discount_pence: Math.round((pricing.single * t.qty - t.total) * 100),
      badge: quantityBadges[t.qty] ?? "",
    })),
    // Hardcoded in product-purchase.tsx.
    blocks(
      "term_",
      [
        { label: "Delivery", text: deliveryRule },
        { label: "Dispatch", text: "UK company, UK warehouse" },
        { label: "Checkout", text: "Guest — no account required" },
        { label: "Payment", text: trustRow.payment, wide: true },
      ],
      "term",
      (item) => ({ label: item.label, text: item.text, wide: Boolean(item.wide) }),
    ),
  ),
  settings: {
    colour_option_name: "Colour",
    size_option_name: "Size",
    anchor: anchors.buy.replace("#", ""),
    title: "",
    strapline: product.strapline,
    per_pair_suffix: "per pair",
    colour_label: "Colour",
    size_label: "Size",
    quantity_label: "Quantity",
    default_colour: colourways[0].name,
    default_quantity: 2,
    cta_label: "Add to cart",
    sold_out_label: "Sold out",
    size_error: "Choose a size first",
    added_suffix: "added",
    saving_line: "You save [pct]% against buying single pairs",
    delivery_line: deliveryRule,
    delivery_note:
      "No delivery date is quoted anywhere on this site yet. Stock is not confirmed, and we will not print a speed we cannot meet.",
    show_bar: true,
    gallery_label: "Product photos",
    proof_title: `Our own film · ${clip.title}`,
    proof_facts: proofFacts.join("\n"),
    proof_video_file: asset(clip.src),
    proof_poster_file: asset(clip.poster),
    guide_label: "Size guide",
    guide_heading: "Size guide",
    guide_intro:
      "Measure the foot rather than relying on shoe size — sizing is not consistent across brands, and the foot length is what actually has to fit.",
    guide_how: sizeGuidance.howTo,
    guide_between: sizeGuidance.between,
    guide_link_label: "The full sizing and fit guide",
    guide_link_url: routes.sizeGuide,
  },
});

/* 2.15 ProofStrip — gated (launchGates.reviews false): renders nothing. -- */

/* 2.10 - 2.14 ------------------------------------------------ details -- */
const panelParts = productDetails.map((panel, p) =>
  merge(
    {
      blocks: {
        [`panel_${p + 1}`]: {
          type: "panel",
          settings: {
            summary: panel.summary,
            anchor: panel.id,
            lede: panel.lede,
            unpublished: panel.unpublished ?? "",
          },
        },
      },
      block_order: [`panel_${p + 1}`],
    },
    blocks(`panel_${p + 1}_row_`, panel.rows, "row", (row) => ({ term: row.term, detail: row.detail })),
  ),
);

add("details", {
  type: "product-details",
  ...merge(
    blocks("fact_", heroSpecs, "fact", (spec) => ({ label: spec.label, value: spec.value })),
    blocks("figure_", diagrams, "figure", (figure) => ({
      image_fallback: asset(figure.src),
      alt: figure.alt,
      caption: figure.caption,
    })),
    ...panelParts,
  ),
  settings: {
    anchor: "details",
    eyebrow: "What it is",
    heading: "A membrane, sealed inside a knitted sock.",
    body: product.description.map(rich).join(""),
    unpublished_label: "Not published yet",
    cta_label: cta.primary,
    cta_link: anchors.buy,
    cta_note: "Back to the top of the page — size, colour and quantity are all there.",
  },
});

/* 2.10 -------------------------------------------------- specification -- */
add("specification", {
  type: "product-specification",
  ...merge(
    blocks("spec_", productSpecs.rows, "spec", (r) => ({ label: r.label, value: r.value })),
    blocks("gap_", productSpecs.pending, "gap", (g) => ({ label: g.label, note: g.note })),
  ),
  settings: {
    anchor: "specification",
    eyebrow: "Specification",
    heading: "Everything we can state.",
    standfirst:
      "Every figure here is checkable, and every gap is a fact we are still confirming rather than a guess.",
    standfirst_strong:
      "Weight, height in centimetres, fibre composition and country of manufacture are published the moment they are.",
    pending_label: "Not published yet",
  },
});

/* 2.6 ------------------------------------------------------- colours -- */
add("colours", {
  type: "product-colours",
  ...blocks(
    "colour_",
    colourNotes.filter((note) => colourways.some((c) => c.id === note.id)),
    "colour",
    (note) => {
      const c = colourways.find((x) => x.id === note.id);
      return { name: c.name, swatch: c.swatch, accent: c.accent, note: note.note };
    },
  ),
  settings: {
    anchor: "colours",
    eyebrow: "Colours",
    heading: "Four, and what each is for.",
    standfirst:
      "One sock in four finishes. There is no technical difference between them — the membrane, the knit and the sizing are identical, so the only thing you are choosing is what it looks like at the ankle.",
  },
});

/* 2.6 -------------------------------------------------------- sizing -- */
add("sizing", {
  type: "product-sizing",
  ...blocks("note_", sizingNotes, "note", (n) => ({ term: n.term, detail: n.detail })),
  settings: {
    anchor: "sizing",
    eyebrow: "Sizing",
    heading: "Measure the foot, not the shoe.",
    standfirst:
      "Shoe sizing is not consistent between brands. Foot length is, and it is the thing that actually has to fit inside the sock.",
    link_label: "Open the size guide",
    link_url: routes.sizeGuide,
  },
});

/* 2.13 + 2.14 ------------------------------------------ after you buy -- */
add("after_you_buy", {
  type: "product-after-you-buy",
  ...blocks("item_", afterYouBuy, "item", (item) => ({
    heading: item.heading,
    detail: item.detail,
    link_label: item.link.label,
    link_url: item.link.href,
  })),
  settings: {
    anchor: "after-you-buy",
    eyebrow: "After you buy",
    heading: "Three things worth knowing now.",
  },
});

/* 2.18 --------------------------------------------------- cross-links -- */
const FEATURED_SLUGS = ["hiking", "all-day-in-boots"];
const featured = activities.filter((a) => FEATURED_SLUGS.includes(a.slug));
if (featured.length !== FEATURED_SLUGS.length) throw new Error("cross-links: a featured activity slug is missing");

add("cross_links", {
  type: "product-cross-links",
  ...blocks("activity_", featured, "activity", (a) => ({ title: a.title, condition: a.condition, link: a.href })),
  settings: {
    anchor: "",
    eyebrow: "Where it gets used",
    heading: "Same sock, different problem.",
    button_1_label: "How it compares",
    button_1_link: "/#comparison",
    button_2_label: "See it in the wet",
    button_2_link: anchors.film,
    more_label: "All five activities",
    more_link: "/#activity",
  },
});

/* 2.16 --------------------------------------------------------- FAQ -- */
/* The page's own questions (productFaqs), not the homepage's. One Faq per
   route: it emits FAQPage schema. */
add("faq", {
  type: "faq-accordion",
  ...blocks("q_", productFaqs, "question", (item) => ({ question: item.question, answer: rich(item.answer) })),
  settings: {
    color_scheme: "paper",
    anchor_id: "faq",
    source: "blocks",
    one_at_a_time: false,
    emit_schema: true,
    eyebrow: "Questions",
    heading: "About this sock, specifically.",
    lede: rich("Answered with the same facts as the rest of this page."),
    help_prefix: "Something not here?",
    help_label: "Phone or email us",
    help_link: anchors.about,
    cta_label: cta.primary,
    cta_link: anchors.buy,
    cta_note: "",
  },
});

/* 2.15 ----------------------------------------- reviews, the position -- */
add("reviews", {
  type: "product-reviews-note",
  settings: {
    show: !site.launchGates.reviews,
    anchor: "reviews",
    eyebrow: "Reviews",
    heading: "There are none yet, and we are not going to invent any.",
    body: "HydroSox is new. A rating with nothing behind it is worth nothing, and a feed of five-star reviews with no negatives in it reads as filtered to exactly the person who is reading it carefully.",
  },
});

write("templates/product.json", { sections, order });
