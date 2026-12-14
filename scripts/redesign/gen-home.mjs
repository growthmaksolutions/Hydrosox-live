/**
 * Writes templates/index.json, sections/header-group.json and
 * sections/footer-group.json from the redesign's own content (src/lib/site.ts)
 * plus the handful of strings the redesign hardcodes in its home components.
 *
 *   node scripts/redesign/gen-home.mjs
 *
 * Re-running overwrites anything changed in the theme editor for these three
 * files — the Shopify GitHub sync commits editor changes back, so pull first.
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
    out[id] = { type: typeof type === "function" ? type(item) : type, settings: toSettings(item, i) };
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

/** "/assets/activities/hiking.webp" → "activity-hiking.webp" (flat theme asset names). */
function asset(src) {
  const rel = src.replace(/^\/assets\//, "");
  if (rel.startsWith("activities/")) return "activity-" + rel.slice("activities/".length).replace("/", "-");
  if (rel.startsWith("product/")) return "product-" + rel.slice("product/".length);
  if (rel.startsWith("wet/")) return "wet-" + rel.slice("wet/".length);
  if (rel.startsWith("construction/")) return "construction-" + rel.slice("construction/".length);
  return rel;
}

const rich = (text) => `<p>${text}</p>`;
const pounds = (n) => Math.round(n * 100);
const { company, cta, anchors, routes, pricing } = site;
const fromPrice = `${pricing.currency}${pricing.single.toFixed(0)}`;

/* ------------------------------------------------------------ homepage -- */

const sections = {};
const order = [];
const add = (id, section) => {
  sections[id] = section;
  order.push(id);
};

add("hero", {
  type: "home-hero",
  settings: {
    eyebrow: "Waterproof socks",
    heading_line_1: "Dry feet on the hill,",
    heading_line_2: "at work and for wudu.",
    body: `One sock for hiking, work, cycling, running and everyday wear — and made to meet the conditions for masah. From ${fromPrice} a pair.`,
    cta_label: cta.primary,
    cta_link: anchors.buy,
    secondary_label: "See how they work",
    secondary_link: anchors.construction,
    image_alt:
      "Four HydroSox colourways shown together — black with grey, white, black with navy, and plain black — each with a woven HydroSox label at the cuff.",
  },
  ...merge(
    blocks("proof", site.proofFacts, "proof", (text) => ({ text })),
    blocks("spec", site.heroSpecs, "spec", (s) => ({ label: s.label, value: s.value })),
  ),
});

add("product", {
  type: "home-product-intro",
  settings: {
    anchor: "product",
    eyebrow: site.productIntro.eyebrow,
    heading: site.productIntro.heading,
    standfirst: site.productIntro.standfirst,
    cta_label: site.productIntro.cta,
    cta_link: anchors.buy,
  },
  ...blocks("card", site.productIntro.cards, "card", (c) => ({ title: c.title, body: c.body })),
});

add("activity", {
  type: "home-activity",
  settings: {
    anchor: "activity",
    eyebrow: "Every terrain",
    heading: "Where people wear them",
    standfirst: "Same sock every time. Pick the page that sounds like your week.",
    closing: "Any pair works for all five. The pages just explain each one properly.",
  },
  ...blocks("card", site.homeActivityCards, "card", (a) => ({
    title: a.title,
    condition: a.condition,
    meta: a.meta,
    link: a.href,
    image_fallback: asset(a.image),
    image_alt: a.imageAlt,
    contain: Boolean(a.contain),
  })),
});

add("construction", {
  type: "home-construction",
  settings: {
    anchor: "construction",
    heading: "How they work",
    standfirst:
      "Three layers. Only the middle one is waterproof, and it never touches your skin or the inside of your boot.",
    link_label: "More on how they’re made",
    link_url: routes.technology,
    frame_prefix: "construction-",
    frame_count: site.constructionSequence.frameCount,
  },
  ...blocks("layer", site.construction, "layer", (l) => ({
    index: l.index,
    name: l.name,
    role: l.role,
    detail: l.detail,
    from: String(l.at[0]),
    to: String(l.at[1]),
  })),
});

add("limits", {
  type: "home-limitations",
  settings: {
    anchor: "limits",
    eyebrow: "Before you buy",
    heading: "What they won’t do",
    body: "Most brands only tell you what their socks do. Here’s the other half, so you know before you buy.",
    cta_label: cta.primary,
    cta_link: anchors.buy,
    secondary_label: "How it is built",
    secondary_link: "#construction",
  },
  ...blocks("limit", site.limitations, "limit", (l) => ({ claim: l.claim, detail: l.detail, fix: l.fix })),
});

add("film", {
  type: "home-film",
  settings: {
    anchor: "in-the-wet",
    eyebrow: "The product film",
    heading: "The sock, in the weather it is for.",
    standfirst:
      "This is our own film rather than an independent test, so take it for what it is — the product in the conditions it is sold for.",
    standfirst_strong: "The claim underneath it is checkable",
    standfirst_after: ", and that is the membrane, not the footage.",
    link_label: "The membrane it is all resting on",
    link_url: "#construction",
  },
  ...blocks("clip", site.wetReel, "clip", (c) => ({
    title: c.title,
    note: c.note,
    description: c.description,
    video_file: asset(c.src),
    poster_file: asset(c.poster),
  })),
});

add("comparison", {
  type: "home-comparison",
  settings: {
    anchor: "comparison",
    eyebrow: site.comparison.eyebrow,
    heading: site.comparison.heading,
    standfirst: site.comparison.standfirst,
    axis_label: "What matters",
    us_label: company.name,
    against: site.comparison.against,
    cta_label: cta.primary,
    cta_link: anchors.buy,
  },
  ...blocks("row", site.comparison.rows, "row", (r) => ({
    axis: r.axis,
    hydrosox: r.hydrosox,
    note: r.note ?? "",
    typical: r.typical,
  })),
});

add("wudu", {
  type: "home-wudu",
  settings: {
    anchor: "wudu",
    eyebrow: site.wuduHome.eyebrow,
    heading: site.wuduHome.heading,
    body: site.wuduHome.body,
    cta_label: site.wuduHome.cta,
    cta_link: `${routes.wudu}#certification`,
  },
});

/** The buy block is shared by home, wudu and activity pages — export its blocks. */
export function buyBlockBlocks({ links } = {}) {
  const single = pounds(pricing.single);
  return merge(
    blocks("colour", site.colourways, "colour", (c) => ({ value: c.name, swatch: c.swatch, accent: c.accent })),
    blocks("size", site.sizes, "size", (s) => ({ value: s.label, sublabel: s.sub, foot: s.foot })),
    blocks("tier", pricing.tiers, "tier", (t) => ({
      label: t.label,
      quantity: t.qty,
      discount_pence: single * t.qty - pounds(t.total),
      badge: site.quantityBadges[t.qty] ?? "",
    })),
    blocks("detail", site.buyBlock.details, "detail", (d) => ({ label: d.label, text: d.text })),
    blocks("link", links ?? [], "link", (l) => ({ label: l.label, url: l.url })),
  );
}

export const buyBlockSettings = {
  product: "hydrosox-waterproof-socks",
  anchor: "buy",
  eyebrow: site.buyBlock.eyebrow,
  heading: site.buyBlock.heading,
  standfirst: site.buyBlock.standfirst,
  default_colour: site.colourways[0].name,
  default_quantity: site.buyBlock.defaultQty,
  note: site.buyBlock.note,
  cta_label: site.buyBlock.cta,
  shipping: site.buyBlock.shipping,
  image_fallback: "product-black-pair.webp",
  image_alt:
    "A pair of black HydroSox crew socks side by side on white, the left and right markings on each foot.",
  proof_facts: site.proofFacts.join("\n"),
  guide_heading: "Size guide",
  guide_intro:
    "Measure the foot rather than relying on shoe size — sizing is not consistent across brands, and the foot length is what actually has to fit.",
  guide_how: site.sizeGuidance.howTo,
  guide_between: site.sizeGuidance.between,
  guide_link_label: "The full sizing and fit guide",
  guide_link_url: routes.sizeGuide,
};

add("buy", {
  type: "buy-block",
  settings: buyBlockSettings,
  ...buyBlockBlocks({
    links: [
      { label: "Full product details", url: routes.product },
      { label: "How it is built", url: anchors.construction },
      { label: "Delivery and sizing", url: anchors.faq },
    ],
  }),
});

// ProofStrip (sitemap 1.5) renders nothing until launchGates.reviews — not ported.

add("faq", {
  type: "faq-accordion",
  settings: {
    color_scheme: "paper",
    anchor_id: "faq",
    source: "blocks",
    one_at_a_time: false,
    // The homepage FAQ emits FAQPage, as the redesign's does. /pages/faq must not.
    emit_schema: true,
    eyebrow: "Questions",
    heading: "Common questions",
    lede: rich("Answered with the same facts as the rest of this page."),
    help_prefix: "Something not here?",
    help_label: "Phone or email us",
    help_link: "#about",
    cta_label: cta.primary,
    cta_link: anchors.buy,
    cta_note: "",
  },
  ...blocks("q", site.faqs, "question", (f) => ({ question: f.question, answer: rich(f.answer) })),
});

const address = `${company.address.street}, ${company.address.locality} ${company.address.postcode}`;
add("about", {
  type: "company-details",
  settings: {
    color_scheme: "wash",
    centre_head: false,
    email_cta: false,
    anchor_id: "about",
    emit_schema: true,
    eyebrow: "",
    heading: "Who we are",
    lede: rich(
      "If something goes wrong you should know who you’re dealing with. Here’s the company, the address and two ways to reach a person.",
    ),
    link_label: "",
  },
  ...blocks(
    "d",
    [
      { label: "Company", kind: "text", value: `${company.name}, UK registered` },
      { label: "Registered address", kind: "address", value: address },
      { label: "Phone", kind: "tel", value: company.phone },
      { label: "WhatsApp", kind: "whatsapp", value: company.whatsapp },
      { label: "Email", kind: "email", value: company.email },
    ],
    "row",
    (r) => r,
  ),
});

add("email", {
  type: "newsletter-offer",
  settings: {
    color_scheme: "blue",
    anchor_id: "",
    eyebrow: site.emailOffer.eyebrow,
    heading: "Get the code before the weather turns.",
    body: rich(site.emailOffer.interaction),
    field_label: "Email address",
    submit_label: "Send my code",
    success_message: `Check your inbox — your code is on its way. ${site.emailOffer.interaction}`,
    tag: "newsletter",
    note: `<p>One email to set you up, then only when there is something worth sending. Unsubscribe any time. See our <a href="${routes.privacy}" title="Privacy policy">privacy policy</a>.</p>`,
  },
});

/* ----------------------------------------------------------------- run -- */

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  write("templates/index.json", { sections, order });

  /* ------------------------------------------------------- header group -- */
  const nav = site.primaryNav.flatMap((item) =>
    item.children
      ? [
          { type: "menu", settings: { label: item.label, link: item.href } },
          ...item.children.map((c) => ({
            type: "menu_item",
            settings: { label: c.label, link: c.href, condition: c.condition ?? "" },
          })),
        ]
      : [{ type: "link", settings: { label: item.label, link: item.href } }],
  );
  write("sections/header-group.json", {
    type: "header",
    name: "Header",
    sections: {
      announcement: { type: "announcement-bar", settings: { text: site.deliveryOffer.bar } },
      header: {
        type: "header",
        settings: { cta_label: cta.primary, cta_link: routes.product, phone: "" },
        ...blocks("nav", nav, (n) => n.type, (n) => n.settings),
      },
    },
    order: ["announcement", "header"],
  });

  /* ------------------------------------------------------- footer group -- */
  const footerItems = [
    ...site.footerNav.flatMap((col) => [
      { type: "column", settings: { heading: col.heading } },
      ...col.links.map((l) => ({ type: "column_link", settings: { label: l.label, link: l.href } })),
    ]),
    ...site.legalNav.map((l) => ({ type: "legal_link", settings: { label: l.label, link: l.href } })),
  ];
  write("sections/footer-group.json", {
    type: "footer",
    name: "Footer",
    sections: {
      // Ordered before the footer so its spacer sits between page and footer.
      sticky_bar: {
        type: "sticky-buy-bar",
        settings: {
          enabled: true,
          everywhere: false,
          title: site.product.name,
          note: site.deliveryRule,
          cta_label: cta.primary,
          cta_link: anchors.buy,
          watch: "#buy",
        },
      },
      footer: {
        type: "footer",
        settings: { legal_line: company.legalLine },
        ...blocks("f", footerItems, (n) => n.type, (n) => n.settings),
      },
      whatsapp: {
        type: "whatsapp-button",
        settings: {
          enabled: true,
          everywhere: false,
          number: "",
          message: "Hi HydroSox — I have a question about your waterproof socks.",
          aria_label: `Message ${company.name} on WhatsApp`,
        },
      },
    },
    order: ["sticky_bar", "footer", "whatsapp"],
  });
}
