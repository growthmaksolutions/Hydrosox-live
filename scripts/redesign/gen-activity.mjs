/**
 * Writes templates/page.<slug>.json for the five activity pages from the
 * redesign's own content (`activities` and friends in hydrosox-redesign/src/lib/site.ts),
 * in the section order of src/components/activity/activity-page.tsx:
 *
 *   breadcrumb · hero (+ spec tiles) · problem · answer · in use · [objection]
 *   · [fit] · buy · [faq] · [notes — only without fit] · limit · siblings · close
 *
 *   node scripts/redesign/gen-activity.mjs
 *
 * Re-run after editing site.ts. Hand edits made in the theme editor are
 * overwritten, so pull them from Shopify first if any were made.
 */
import { existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { site } from "./load-content.mjs";

const theme = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const {
  activities,
  anchors,
  buyBlock,
  colourways,
  cta,
  heroSpecs,
  pricing,
  product,
  proofFacts,
  routes,
  sizeGuidance,
  sizes,
  wetReel,
} = site;

/* Redesign public path → flat theme asset name (see the asset copy step). */
function asset(src) {
  const m = src.match(/^\/assets\/activities\/([^/]+)(?:\/(\d+))?\.webp$/);
  if (!m) throw new Error(`No asset mapping for ${src}`);
  const name = m[2] ? `activity-${m[1]}-${m[2]}.webp` : `activity-${m[1]}.webp`;
  if (!existsSync(join(theme, "assets", name))) throw new Error(`Missing theme asset ${name}`);
  return name;
}

const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* One section with ordered blocks. */
function section(type, settings, blocks = []) {
  const out = { type, settings };
  if (blocks.length) {
    out.blocks = {};
    out.block_order = [];
    blocks.forEach(([btype, bsettings], i) => {
      const id = `${btype}_${String(i + 1).padStart(2, "0")}`;
      out.blocks[id] = { type: btype, settings: bsettings };
      out.block_order.push(id);
    });
  }
  return out;
}

const clip = wetReel.find((c) => c.id === "running") ?? wetReel[0];
const clipFile = (p) => `wet-${p.split("/").pop()}`;

/* The shared <BuyWidget/>, as buy-block blocks and settings. */
function buySection(activity, faqHref) {
  const blocks = [
    ...colourways.map((c) => ["colour", { value: c.name, swatch: c.swatch, accent: c.accent }]),
    ...sizes.map((s) => ["size", { value: s.label, sublabel: s.sub, foot: s.foot }]),
    ...pricing.tiers.map((t) => [
      "tier",
      {
        label: t.label,
        quantity: t.qty,
        discount_pence: Math.round((pricing.single * t.qty - t.total) * 100),
        badge: buyBlock.tierBadges[t.qty] ?? "",
      },
    ]),
    ...buyBlock.details.map((d) => ["detail", { label: d.label, text: d.text }]),
    ["link", { label: "Full product details", url: routes.product }],
    ["link", { label: "How it is built", url: anchors.construction }],
    ["link", { label: "Delivery and sizing", url: faqHref }],
  ];
  const defaultColour =
    activity.slug === "running-and-trail" ? colourways.find((c) => c.id === "white").name : colourways[0].name;
  return section(
    "buy-block",
    {
      anchor: "buy",
      eyebrow: buyBlock.eyebrow,
      heading: buyBlock.heading,
      standfirst: buyBlock.standfirst,
      default_colour: defaultColour,
      default_quantity: buyBlock.defaultQty,
      note: buyBlock.note,
      cta_label: buyBlock.cta,
      shipping: buyBlock.shipping,
      image_fallback: asset(activity.image),
      image_alt: activity.imageAlt,
      proof_title: `Our own film · ${clip.title}`,
      proof_facts: proofFacts.join("\n"),
      proof_video_file: clipFile(clip.src),
      proof_poster_file: clipFile(clip.poster),
      guide_label: "Size guide",
      guide_heading: "Size guide",
      guide_intro:
        "Measure the foot rather than relying on shoe size — sizing is not consistent across brands, and the foot length is what actually has to fit.",
      guide_how: sizeGuidance.howTo,
      guide_between: sizeGuidance.between,
      guide_link_label: "The full sizing and fit guide",
      guide_link_url: routes.sizeGuide,
    },
    blocks,
  );
}

function template(activity) {
  const { page } = activity;
  const faqId = `${activity.slug}-faq`;
  const hasFaq = Boolean(page.faqs?.length);
  const sections = {};
  const order = [];
  const add = (id, s) => {
    sections[id] = s;
    order.push(id);
  };

  add(
    "breadcrumb",
    section("breadcrumb", {
      color_scheme: "paper",
      home_label: "Home",
      parent_label: product.name,
      parent_url: routes.product,
      current_label: activity.title,
      aria_label: "Breadcrumb",
    }),
  );

  add(
    "hero",
    section(
      "activity-hero",
      {
        index: activity.index,
        eyebrow: "Shop by use",
        heading: page.heading,
        lede: page.lede,
        image_fallback: asset(activity.image),
        image_alt: activity.imageAlt,
        cta_label: cta.primary,
        cta_link: anchors.buy,
        secondary_label: "See how it is built",
        secondary_link: anchors.construction,
        proof_facts: proofFacts.join("\n"),
      },
      heroSpecs.map((s) => ["spec", { label: s.label, value: s.value }]),
    ),
  );

  add(
    "problem",
    section(
      "activity-cards",
      { layout: "problem", eyebrow: "The problem", heading: page.problem.heading, body: page.problem.body },
      page.problem.points.map((p) => ["point", { title: p.title, detail: p.detail }]),
    ),
  );

  add(
    "answer",
    section(
      "activity-answer",
      {
        eyebrow: "What answers it",
        heading: page.answer.heading,
        body: page.answer.body,
        link_label: "The three layers, in section",
        link_url: anchors.construction,
        video_file: clipFile(clip.src),
        poster_file: clipFile(clip.poster),
        caption: `Our own film · ${clip.title}`,
      },
      page.answer.points.map((p) => ["point", { index: p.index, title: p.title, detail: p.detail }]),
    ),
  );

  add(
    "in_use",
    section(
      "activity-gallery",
      {
        eyebrow: "In use",
        heading: "The same pair, in the conditions this page is about.",
        shot_brief: activity.shotBrief,
      },
      (activity.gallery ?? []).map((g) => ["shot", { image_file: asset(g.src), alt: g.alt, caption: g.caption }]),
    ),
  );

  if (page.objection) {
    add(
      "objection",
      section(
        "activity-cards",
        { layout: "objection", eyebrow: "Blisters", heading: page.objection.heading, body: page.objection.body },
        page.objection.points.map((p) => ["point", { title: p.title, detail: p.detail }]),
      ),
    );
  }

  if (page.fit) {
    add(
      "fit",
      section(
        "activity-fit",
        {
          eyebrow: "Fit",
          heading: page.fit.heading,
          body: page.fit.body,
          link_label: page.fit.link?.label ?? "",
          link_url: page.fit.link?.href ?? "",
        },
        page.fit.points.map((p) => ["point", { title: p.title, detail: p.detail }]),
      ),
    );
  }

  add("buy", buySection(activity, hasFaq ? `#${faqId}` : anchors.faq));

  if (hasFaq) {
    add(
      "faq",
      section(
        "faq-accordion",
        {
          color_scheme: "paper",
          anchor_id: faqId,
          source: "blocks",
          one_at_a_time: false,
          // The redesign's <Faq/> emits FAQPage per instance; these questions
          // are this page's own, so no other page claims them.
          emit_schema: true,
          eyebrow: "Questions",
          heading: "The things people ask on this page.",
          lede: "<p>Answered with the same facts as the rest of this page.</p>",
          help_prefix: "Something not here?",
          help_label: "Phone or email us",
          help_link: anchors.about,
          cta_label: cta.primary,
          cta_link: anchors.buy,
          cta_note: "",
        },
        page.faqs.map((f) => ["question", { question: f.question, answer: `<p>${escapeHtml(f.answer)}</p>` }]),
      ),
    );
  }

  // Practical notes render only where the richer `fit` block is absent.
  if (!page.fit) {
    add(
      "notes",
      section(
        "activity-cards",
        {
          layout: "notes",
          eyebrow: "In practice",
          heading: page.notes.heading,
          button_1_label: "Size guide",
          button_1_link: routes.sizeGuide,
          button_2_label: "Care & washing",
          button_2_link: routes.care,
        },
        page.notes.points.map((p) => ["point", { title: p.title, detail: p.detail }]),
      ),
    );
  }

  add(
    "limit",
    section("activity-limit", {
      eyebrow: "What it will not do",
      heading: page.limit.heading,
      body: page.limit.body,
      note: "Every limit we know about is published, not only this one.",
      link_label: "Read the rest",
      link_url: "/#limits",
    }),
  );

  add(
    "siblings",
    section(
      "activity-siblings",
      { eyebrow: "Other ways people wear them", heading: "Same sock, different day." },
      activities
        .filter((other) => other.slug !== activity.slug)
        .map((o) => ["activity", { title: o.title, condition: o.condition, url: o.href }]),
    ),
  );

  add(
    "close",
    section("activity-close", {
      heading: `One sock. ${activity.meta}.`,
      cta_label: cta.primary,
      cta_link: anchors.buy,
      secondary_label: "How it compares",
      secondary_link: "/#comparison",
      trade_prefix: "Buying for a team?",
      trade_label: activity.slug === "all-day-in-boots" ? "Trade enquiries" : "",
      trade_link: routes.partner,
    }),
  );

  return { sections, order };
}

for (const activity of activities) {
  const expected = `/pages/${activity.slug}`;
  if (activity.href !== expected) throw new Error(`${activity.slug}: href ${activity.href} is not ${expected}`);
  const file = join(theme, "templates", `page.${activity.slug}.json`);
  writeFileSync(file, `${JSON.stringify(template(activity), null, 2)}\n`);
  console.log(`wrote templates/page.${activity.slug}.json — ${template(activity).order.join(" · ")}`);
}
