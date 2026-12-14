#!/usr/bin/env node
/**
 * Writes the content-page templates from the redesign's own copy
 * (hydrosox-redesign/src/lib/site.ts and content-pages.ts), so the theme says
 * exactly what the reference says:
 *
 *   templates/page.technology.json        src/app/pages/technology/page.tsx
 *   templates/page.size-guide.json        src/app/pages/size-guide/page.tsx
 *   templates/page.care-and-washing.json  src/app/pages/care-and-washing/page.tsx
 *   templates/page.about.json             src/app/pages/about/page.tsx
 *   templates/page.partner-with-us.json   src/app/pages/partner-with-us/page.tsx
 *   templates/page.wudu-socks.json        src/app/pages/wudu-socks/page.tsx
 *   templates/404.json                    src/app/not-found.tsx
 *
 * Run: node scripts/redesign/gen-content.mjs
 *
 * These OVERWRITE the templates of the same name, including edits made in the
 * theme editor. Re-run only when the redesign copy changes; after launch,
 * edit in the theme editor instead.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { contentPages, site } from './load-content.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { technologyPage, sizePage, carePage, aboutPage, partnerPage, companyRegister } = contentPages;
const {
  activities,
  anchors,
  buyBlock,
  colourways,
  company,
  cta,
  deliveryRule,
  pricing,
  puttingOnImage,
  routes,
  sizeGuidance,
  sizes,
  wudu,
  wuduPage,
  launchGates,
} = site;

/* ------------------------------------------------------------- helpers -- */

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** A richtext setting value: one paragraph. */
const rich = (s) => `<p>${esc(s)}</p>`;
/** "/assets/product/putting-on.webp" → the flat theme asset name. */
const asset = (src) =>
  src
    .replace(/^\/assets\//, '')
    .replace(/^product\//, 'product-')
    .replace(/^activities\//, 'activity-')
    .replace(/^wet\//, 'wet-')
    .replace(/\//g, '-');

/**
 * One section: blocks given as an array get ids b1, b2 … in order.
 */
function section(type, settings = {}, blocks = []) {
  const out = { type, settings };
  if (blocks.length) {
    out.blocks = {};
    out.block_order = [];
    blocks.forEach((block, i) => {
      const id = `b${i + 1}`;
      out.blocks[id] = { type: block.type, settings: block.settings ?? {} };
      out.block_order.push(id);
    });
  }
  return out;
}

function template(entries) {
  const sections = {};
  const order = [];
  for (const [id, value] of entries) {
    sections[id] = value;
    order.push(id);
  }
  return { sections, order };
}

function write(name, data) {
  const file = join(root, 'templates', `${name}.json`);
  const json = JSON.stringify(data, null, 2);
  JSON.parse(json); // belt and braces
  writeFileSync(file, `${json}\n`);
  console.log(`wrote templates/${name}.json (${data.order.length} sections)`);
}

/** The shared <Faq/>, as the restyled faq-accordion section. */
function faq({ items, id, eyebrow, heading, standfirst, buyHref }) {
  return section(
    'faq-accordion',
    {
      color_scheme: 'paper',
      anchor_id: id,
      source: 'blocks',
      one_at_a_time: false,
      // The redesign emits FAQPage per instance; each page's questions are its
      // own, so no two pages claim the same set.
      emit_schema: true,
      eyebrow,
      heading,
      lede: rich(standfirst),
      help_prefix: 'Something not here?',
      help_label: 'Phone or email us',
      help_link: anchors.about,
      cta_label: cta.primary,
      cta_link: buyHref,
      cta_note: '',
    },
    items.map((item) => ({
      type: 'question',
      settings: { question: item.question, answer: rich(item.answer) },
    })),
  );
}

const groundBlocks = (items, type = 'card') =>
  items.map((item) => ({ type, settings: { title: item.title, detail: item.detail } }));

/** The register rows (companyRegister): brand settings supply the values. */
const registerBlocks = companyRegister.map((row) => {
  const kind =
    row.label === 'Registered address'
      ? 'address'
      : row.label === 'Phone'
        ? 'tel'
        : row.label === 'Email'
          ? 'email'
          : 'text';
  return {
    type: 'row',
    settings: { label: row.label, kind, value: kind === 'text' ? row.value : '' },
  };
});

const priceCaption = `${deliveryRule} · 14-day returns · Guest checkout`;

/* ----------------------------------------------------------- technology -- */

write(
  'page.technology',
  template([
    [
      'crumb',
      section('breadcrumb', {
        color_scheme: 'paper',
        home_label: 'Home',
        parent_label: '',
        current_label: 'The Technology',
        aria_label: 'Breadcrumb',
      }),
    ],
    ['hero', section('content-hero', technologyPage.hero)],
    [
      'membrane',
      section(
        'content-prose',
        {
          ground: 'paper',
          pace: 'pace-base',
          eyebrow: technologyPage.membrane.eyebrow,
          heading: technologyPage.membrane.heading,
        },
        technologyPage.membrane.body.map((text) => ({ type: 'paragraph', settings: { text } })),
      ),
    ],
    [
      'layers',
      section(
        'content-steps',
        {
          ground: 'wash',
          pace: 'pace-base',
          eyebrow: technologyPage.layers.eyebrow,
          heading: technologyPage.layers.heading,
          note: technologyPage.layers.note,
        },
        technologyPage.layers.items.map((item) => ({
          type: 'step',
          settings: { index: item.index, title: item.title, role: item.role, detail: item.detail },
        })),
      ),
    ],
    [
      'breathability',
      section(
        'content-ledger',
        {
          ground: 'paper',
          pace: 'pace-base',
          eyebrow: technologyPage.breathability.eyebrow,
          heading: technologyPage.breathability.heading,
          standfirst: technologyPage.breathability.standfirst,
          link_label: technologyPage.breathability.link.label,
          link_url: technologyPage.breathability.link.href,
        },
        groundBlocks(technologyPage.breathability.items, 'row'),
      ),
    ],
    [
      'testing',
      section('content-statement', { ground: 'blue-wash', pace: 'pace-loose', ...technologyPage.testing }),
    ],
    [
      'failure',
      // <CardGrid/> ignores the `link` in this data; so does the port.
      section(
        'content-cards',
        {
          ground: 'paper',
          pace: 'pace-base',
          columns: '4',
          eyebrow: technologyPage.failure.eyebrow,
          heading: technologyPage.failure.heading,
          standfirst: technologyPage.failure.standfirst,
        },
        groundBlocks(technologyPage.failure.items),
      ),
    ],
    [
      'faq',
      faq({
        items: technologyPage.faqs,
        id: 'technology-faq',
        buyHref: routes.product,
        eyebrow: 'Questions',
        heading: 'The technical ones.',
        standfirst:
          'About the mechanism rather than about the product. Where we do not have a number, the answer says so.',
      }),
    ],
    [
      'close',
      section('content-close', {
        scale: 'standard',
        eyebrow: 'The product',
        heading: 'The mechanism is the argument. This is the sock.',
        body: '',
        primary_label: cta.primary,
        primary_link: routes.product,
        secondary_label: 'How to wash them',
        secondary_link: routes.care,
        caption: priceCaption,
      }),
    ],
  ]),
);

/* ----------------------------------------------------------- size guide -- */

write(
  'page.size-guide',
  template([
    ['hero', section('content-hero', sizePage.hero)],
    [
      'bands',
      section(
        'content-size-table',
        {
          eyebrow: sizePage.bands.eyebrow,
          heading: sizePage.bands.heading,
          standfirst: sizePage.bands.standfirst,
        },
        sizePage.bands.items.map((band) => ({
          type: 'band',
          settings: { label: band.label, foot: band.foot, uk: band.sub, eu: band.eu, us: band.us },
        })),
      ),
    ],
    [
      'measuring',
      section(
        'content-cards',
        {
          ground: 'wash',
          pace: 'pace-base',
          columns: '2',
          eyebrow: sizePage.measuring.eyebrow,
          heading: sizePage.measuring.heading,
        },
        groundBlocks(sizePage.measuring.items),
      ),
    ],
    [
      'faq',
      faq({
        items: sizePage.faqs,
        id: 'size-faq',
        buyHref: routes.product,
        eyebrow: 'Questions',
        heading: 'Before you choose a band.',
        standfirst: 'Answered with the same facts as the rest of this page.',
      }),
    ],
    [
      'close',
      section(
        'content-close',
        {
          scale: 'standard',
          eyebrow: 'The product',
          heading: 'Measured, and ready to order.',
          body: '',
          size_intro: 'I measured, and I’m a…',
          size_product_url: routes.product,
          primary_label: cta.primary,
          primary_link: routes.product,
          secondary_label: 'Care and washing',
          secondary_link: routes.care,
          caption: priceCaption,
        },
        sizes.map((s) => ({ type: 'size', settings: { label: s.label, sub: s.sub, id: s.id } })),
      ),
    ],
  ]),
);

/* ------------------------------------------------------ care and washing -- */

write(
  'page.care-and-washing',
  template([
    ['hero', section('content-hero', carePage.hero)],
    [
      'washing',
      section(
        'content-ledger',
        { ground: 'paper', pace: 'pace-base', eyebrow: carePage.washing.eyebrow, heading: carePage.washing.heading },
        groundBlocks(carePage.washing.items, 'row'),
      ),
    ],
    [
      'damage',
      section(
        'content-cards',
        { ground: 'wash', pace: 'pace-base', columns: '2', eyebrow: carePage.damage.eyebrow, heading: carePage.damage.heading },
        groundBlocks(carePage.damage.items),
      ),
    ],
    [
      'stops',
      section(
        'content-split',
        {
          ground: 'paper',
          pace: 'pace-base',
          eyebrow: carePage.stops.eyebrow,
          heading: carePage.stops.heading,
          standfirst: carePage.stops.standfirst,
          link_label: carePage.stops.link.label,
          link_url: carePage.stops.link.href,
        },
        groundBlocks(carePage.stops.items, 'item'),
      ),
    ],
    ['lifespan', section('content-statement', { ground: 'blue-wash', pace: 'pace-loose', ...carePage.lifespan })],
    [
      'faq',
      faq({
        items: carePage.faqs,
        id: 'care-faq',
        buyHref: routes.product,
        eyebrow: 'Questions',
        heading: 'About washing them.',
        standfirst: 'Answered with the same facts as the rest of this page.',
      }),
    ],
    [
      'close',
      section('content-close', {
        scale: 'standard',
        ...carePage.close,
        primary_label: `Replace a pair — ${pricing.currency}${pricing.single.toFixed(0)}`,
        primary_link: routes.product,
        secondary_label: 'How a membrane works',
        secondary_link: routes.technology,
        caption: '',
      }),
    ],
  ]),
);

/* ---------------------------------------------------------------- about -- */

write(
  'page.about',
  template([
    ['hero', section('content-hero', aboutPage.hero)],
    [
      'saying',
      section(
        'content-cards',
        { ground: 'paper', pace: 'pace-base', columns: '4', eyebrow: aboutPage.saying.eyebrow, heading: aboutPage.saying.heading },
        groundBlocks(aboutPage.saying.items),
      ),
    ],
    [
      'register',
      section('content-register', { ground: 'wash', pace: 'pace-base', ...aboutPage.register }, registerBlocks),
    ],
    [
      'close',
      section('content-close', {
        scale: 'standard',
        ...aboutPage.close,
        primary_label: cta.primary,
        primary_link: routes.product,
        secondary_label: 'How it is built',
        secondary_link: routes.technology,
        caption: '',
      }),
    ],
  ]),
);

/* ------------------------------------------------------- partner with us -- */

write(
  'page.partner-with-us',
  template([
    ['hero', section('content-hero', partnerPage.hero)],
    [
      'stocking',
      section(
        'content-ledger',
        { ground: 'paper', pace: 'pace-base', eyebrow: partnerPage.stocking.eyebrow, heading: partnerPage.stocking.heading },
        groundBlocks(partnerPage.stocking.items, 'row'),
      ),
    ],
    [
      'audience',
      section(
        'content-cards',
        { ground: 'wash', pace: 'pace-base', columns: '2', eyebrow: partnerPage.audience.eyebrow, heading: partnerPage.audience.heading },
        groundBlocks(partnerPage.audience.items),
      ),
    ],
    [
      'direct',
      section('content-register', { ground: 'paper', pace: 'pace-tight', ...partnerPage.direct }, registerBlocks),
    ],
    [
      'enquiry',
      section(
        'content-enquiry-form',
        {
          ground: 'wash',
          anchor: 'enquiry',
          eyebrow: partnerPage.form.eyebrow,
          heading: partnerPage.form.heading,
          body: partnerPage.form.body,
          submit_label: partnerPage.form.submit,
          privacy: partnerPage.form.privacy,
          privacy_link_label: 'privacy policy',
          privacy_url: routes.privacy,
          success_message: 'Thank you. Your enquiry has reached a person, and we will reply by email.',
          source_tag: 'Partner with us',
        },
        partnerPage.form.enquiryTypes.map((label) => ({ type: 'choice', settings: { label } })),
      ),
    ],
    [
      'close',
      section('content-close', {
        scale: 'standard',
        ...partnerPage.close,
        primary_label: 'Press',
        primary_link: routes.press,
        secondary_label: 'Our partners',
        secondary_link: routes.ourPartners,
        caption: '',
      }),
    ],
  ]),
);

/* ------------------------------------------------------------ wudu socks -- */

const wuduCopy = launchGates.wudu ? wudu.certified : wudu.uncertified;
const tierDiscountPence = (tier) => Math.round((pricing.single * tier.qty - tier.total) * 100);

/** The shared <BuyWidget/>, as the buy-block section, with this page's props. */
const wuduBuy = section(
  'buy-block',
  {
    product: 'hydrosox-waterproof-socks',
    colour_option_name: 'Colour',
    size_option_name: 'Size',
    anchor: 'buy',
    eyebrow: buyBlock.eyebrow,
    heading: buyBlock.heading,
    standfirst: buyBlock.standfirst,
    // White selected first, so the choice matches the photo beside it.
    default_colour: colourways.find((c) => c.id === 'white').name,
    default_quantity: buyBlock.defaultQty,
    note: buyBlock.note,
    cta_label: buyBlock.cta,
    shipping: buyBlock.shipping,
    image_fallback: asset(puttingOnImage.src),
    image_alt: puttingOnImage.alt,
    guide_label: 'Size guide',
    guide_heading: 'Size guide',
    guide_intro:
      'Measure the foot rather than relying on shoe size — sizing is not consistent across brands, and the foot length is what actually has to fit.',
    guide_how: sizeGuidance.howTo,
    guide_between: sizeGuidance.between,
    guide_link_label: 'The full sizing and fit guide',
    guide_link_url: routes.sizeGuide,
  },
  [
    ...colourways.map((c) => ({ type: 'colour', settings: { value: c.name, swatch: c.swatch, accent: c.accent } })),
    ...sizes.map((s) => ({ type: 'size', settings: { value: s.label, sublabel: s.sub, foot: s.foot } })),
    ...pricing.tiers.map((t) => ({
      type: 'tier',
      settings: {
        label: t.label,
        quantity: t.qty,
        discount_pence: tierDiscountPence(t),
        badge: buyBlock.tierBadges[t.qty] ?? '',
      },
    })),
    ...buyBlock.details.map((d) => ({ type: 'detail', settings: { label: d.label, text: d.text } })),
    { type: 'link', settings: { label: 'Full product details', url: routes.product } },
    { type: 'link', settings: { label: 'How it is built', url: anchors.construction } },
    { type: 'link', settings: { label: 'Delivery and sizing', url: '#wudu-faq' } },
  ],
);

write(
  'page.wudu-socks',
  template([
    [
      'hero',
      section(
        'content-wudu-hero',
        {
          eyebrow: wuduCopy.eyebrow,
          heading: wuduCopy.heading,
          body: 'Waterproof, structured to hold its shape, shaped to stay on the foot. Those are physical properties we can state plainly. What they mean for you is yours to judge.',
          cta_label: cta.primary,
          cta_link: anchors.buy,
          caption: `From ${pricing.currency}${pricing.single.toFixed(0)} a pair · ${deliveryRule} · 14-day returns`,
        },
        [
          ...wuduPage.hero.links.map((l) => ({ type: 'link', settings: { label: l.label, url: l.href } })),
          ...wuduPage.properties.items.map((p) => ({ type: 'condition', settings: { index: p.index, title: p.title } })),
        ],
      ),
    ],
    [
      'certification',
      section(
        'content-wudu-certification',
        {
          anchor: 'certification',
          eyebrow: wuduPage.certification.eyebrow,
          heading: wuduPage.certification.heading,
        },
        wuduPage.certification.points.map((p) => ({ type: 'point', settings: { title: p.title, detail: p.detail } })),
      ),
    ],
    [
      'properties',
      section(
        'content-wudu-properties',
        {
          eyebrow: wuduPage.properties.eyebrow,
          heading: wuduPage.properties.heading,
          image_fallback: asset(wudu.image.src),
          image_alt: wudu.image.alt,
          caption: 'A pair of black HydroSox standing upright unworn, holding their shape.',
        },
        wuduPage.properties.items.map((p) => ({
          type: 'property',
          settings: { index: p.index, title: p.title, detail: p.detail },
        })),
      ),
    ],
    [
      'difference',
      section(
        'content-wudu-difference',
        {
          eyebrow: wuduPage.difference.eyebrow,
          heading: wuduPage.difference.heading,
          standfirst: wuduPage.difference.standfirst,
        },
        groundBlocks(wuduPage.difference.items, 'row'),
      ),
    ],
    [
      'everyday',
      section(
        'content-wudu-everyday',
        {
          eyebrow: wuduPage.everyday.eyebrow,
          heading: wuduPage.everyday.heading,
          standfirst: wuduPage.everyday.standfirst,
          link_label: wuduPage.everyday.link.label,
          link_url: wuduPage.everyday.link.href,
        },
        groundBlocks(wuduPage.everyday.items, 'item'),
      ),
    ],
    [
      'travel',
      section(
        'content-wudu-travel',
        {
          eyebrow: wuduPage.travel.eyebrow,
          heading: wuduPage.travel.heading,
          preset_label: 'Travelling for Umrah? Take three pairs',
          preset_qty: 3,
          preset_target: anchors.buy,
        },
        groundBlocks(wuduPage.travel.items, 'item'),
      ),
    ],
    ['buy', wuduBuy],
    [
      'faq',
      faq({
        items: wuduPage.faqs,
        id: 'wudu-faq',
        buyHref: anchors.buy,
        eyebrow: 'Questions',
        heading: 'The things people ask before they buy.',
        standfirst:
          'Answered with the same facts as the rest of this page. Where a question is one of jurisprudence rather than of construction, the answer says so instead of guessing.',
      }),
    ],
    [
      'ask',
      section(
        'content-wudu-ask',
        {
          eyebrow: wuduPage.scholarly.eyebrow,
          heading: wuduPage.scholarly.heading,
          body: wuduPage.scholarly.body,
          whatsapp_label: 'Ask on WhatsApp',
          whatsapp_text: 'I have a question about wudu socks',
        },
        [
          { type: 'row', settings: { label: 'Company', kind: 'text', value: company.legalLine } },
          { type: 'row', settings: { label: 'Registered address', kind: 'address', value: '' } },
          { type: 'row', settings: { label: 'Phone', kind: 'tel', value: '' } },
          { type: 'row', settings: { label: 'Email', kind: 'email', value: '' } },
        ],
      ),
    ],
    [
      'close',
      section('content-close', {
        scale: 'large',
        ...wuduPage.close,
        primary_label: cta.primary,
        primary_link: anchors.buy,
        secondary_label: 'Full product details',
        secondary_link: routes.product,
        caption: '',
      }),
    ],
  ]),
);

/* ------------------------------------------------------------------ 404 -- */

write(
  '404',
  template([
    [
      'main',
      section(
        'main-404',
        {
          eyebrow: '404',
          heading: 'This page has moved, or never existed.',
          body: 'The link may be out of date. Everything below still works.',
          primary_label: 'Shop HydroSox',
          primary_link: routes.product,
          secondary_label: 'Browse guides',
          secondary_link: routes.guides,
        },
        activities.map((a) => ({ type: 'route', settings: { label: a.title, index: a.index, link: a.href } })),
      ),
    ],
  ]),
);
