/**
 * <hs-product> — the PDP purchase panel (redesign <ProductPurchase/>), wired to
 * Shopify. Gallery strip, colour / size / quantity tiers, live prices, the
 * floating buy bar, and a real add to cart.
 *
 * Wrapped in an IIFE: hs-buy.js declares top-level helpers with the same names,
 * and two classic scripts sharing a top-level `const` would throw.
 *
 * Markup contract (data attributes only — classes follow aria-pressed /
 * aria-current / data-atc through Tailwind variants, so nothing here adds or
 * removes a utility class except `hidden`):
 *   [data-variants]        JSON: [{ id, available, price, options }]
 *   [data-gallery-strip] [data-gallery-thumb=i] [data-gallery-index] [data-gallery-caption]
 *   [data-gallery-colour-slide=i]  the slide that follows the picked colour; its
 *                              thumb carries data-colour-caption ("[colour], …")
 *   [data-colour-photo-base] [data-colour-photo=value]   stacked photo layers
 *   [data-colour] [data-size] [data-tier] (data-qty, data-discount, data-label)
 *   [data-total] [data-save] inside each tier
 *   [data-price-total] [data-price-per] [data-price-per-value] [data-colour-name]
 *   [data-variant-id] [data-quantity]   hidden form inputs
 *   [data-submit] [data-submit-label] [data-submit-total] [data-saving]
 *   [data-panel-atc]       the panel's own button, watched for the bar
 *   [data-pdp-bar] (data-atc) [data-bar-total] [data-bar-label]
 *
 * Prices: total = variant price × qty − tier discount (pence); per pair rounded
 * DOWN in whole pence; saving % = discount / gross, rounded.
 */
(() => {
  const PRESET_EVENT = 'hydrosox:buy-preset';

  function formatMoney(cents, format) {
    const value = Number(cents) || 0;
    const group = (num, precision, thousands, decimal) => {
      const [whole, fraction] = (num / 100).toFixed(precision).split('.');
      const grouped = whole.replace(/(\d)(?=(\d\d\d)+(?!\d))/g, `$1${thousands}`);
      return fraction ? `${grouped}${decimal}${fraction}` : grouped;
    };
    const fmt = format || '£{{amount}}';
    const match = fmt.match(/\{\{\s*(\w+)\s*\}\}/);
    if (!match) return fmt;
    const styles = {
      amount: () => group(value, 2, ',', '.'),
      amount_no_decimals: () => group(value, 0, ',', '.'),
      amount_with_comma_separator: () => group(value, 2, '.', ','),
      amount_no_decimals_with_comma_separator: () => group(value, 0, '.', ','),
      amount_with_space_separator: () => group(value, 2, ' ', ','),
      amount_no_decimals_with_space_separator: () => group(value, 0, ' ', ','),
    };
    return fmt.replace(match[0], (styles[match[1]] || styles.amount)());
  }

  /** "Black / Grey" → "black-grey", the id site.ts uses for presets. */
  const toId = (value) =>
    String(value || '')
      .toLowerCase()
      .replace(/\s*\/\s*/g, '-')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

  class HSProduct extends HTMLElement {
    connectedCallback() {
      try {
        this.variants = JSON.parse(this.querySelector('[data-variants]')?.textContent || '[]');
      } catch {
        this.variants = [];
      }
      this.money = this.dataset.moneyFormat;
      this.colourIndex = parseInt(this.dataset.colourIndex || '0', 10) - 1;
      this.sizeIndex = parseInt(this.dataset.sizeIndex || '0', 10) - 1;

      this.colourButtons = [...this.querySelectorAll('[data-colour]')];
      this.sizeButtons = [...this.querySelectorAll('[data-size]')];
      this.tierButtons = [...this.querySelectorAll('[data-tier]')];
      this.submits = [...this.querySelectorAll('[data-submit]')];
      this.form = this.querySelector('[data-buy-form]');
      this.bar = this.querySelector('[data-pdp-bar]');

      const pressed = (list) => list.find((b) => b.getAttribute('aria-pressed') === 'true');
      this.state = {
        colour: pressed(this.colourButtons)?.dataset.colour ?? null,
        size: null,
        qty: parseInt(pressed(this.tierButtons)?.dataset.qty || this.tierButtons[0]?.dataset.qty || '1', 10),
      };

      this.colourButtons.forEach((b) => b.addEventListener('click', () => this.set({ colour: b.dataset.colour })));
      this.sizeButtons.forEach((b) => b.addEventListener('click', () => this.set({ size: b.dataset.size })));
      this.tierButtons.forEach((b) => b.addEventListener('click', () => this.set({ qty: parseInt(b.dataset.qty, 10) })));
      this.form?.addEventListener('submit', (event) => this.onSubmit(event));

      this.setupGallery();
      this.setupBar();

      const params = new URLSearchParams(window.location.search);
      this.applyPreset({
        size: params.get('size') ?? undefined,
        colour: params.get('colour') ?? undefined,
        qty: Number(params.get('qty')) || undefined,
      });
      this.onPreset = (event) => this.applyPreset(event.detail || {});
      window.addEventListener(PRESET_EVENT, this.onPreset);

      this.render();
    }

    disconnectedCallback() {
      window.removeEventListener(PRESET_EVENT, this.onPreset);
      this.io?.disconnect();
    }

    /* ------------------------------------------------------------ gallery -- */
    setupGallery() {
      const strip = this.querySelector('[data-gallery-strip]');
      const thumbs = [...this.querySelectorAll('[data-gallery-thumb]')];
      if (!strip) return;
      const counter = this.querySelector('[data-gallery-index]');
      const caption = this.querySelector('[data-gallery-caption]');
      let current = 0;

      const mark = (i) => {
        if (i === current) return;
        current = i;
        if (counter) counter.textContent = String(i + 1);
        thumbs.forEach((t, n) => t.setAttribute('aria-current', String(n === i)));
        if (caption && thumbs[i]) caption.textContent = thumbs[i].dataset.caption || '';
      };

      this.gallery = {
        strip,
        thumbs,
        caption,
        current: () => current,
        colourSlide: strip.querySelector('[data-gallery-colour-slide]'),
      };

      strip.addEventListener(
        'scroll',
        () => {
          const width = strip.clientWidth || 1;
          mark(Math.round(strip.scrollLeft / width));
        },
        { passive: true },
      );

      thumbs.forEach((t) =>
        t.addEventListener('click', () => {
          const i = parseInt(t.dataset.galleryThumb, 10);
          strip.scrollTo({ left: i * strip.clientWidth, behavior: 'smooth' });
        }),
      );
    }

    /* -------------------------------------------------------- buy bar -- */
    /* From lg the bar is parked while the panel's own button is on screen. */
    setupBar() {
      const atc = this.querySelector('[data-panel-atc]');
      if (!this.bar || !atc || !('IntersectionObserver' in window)) return;
      this.io = new IntersectionObserver(
        ([entry]) => {
          this.bar.dataset.atc = entry.isIntersecting ? 'visible' : 'hidden';
        },
        // Treat "under the sticky chrome" as out of view, not as visible.
        { rootMargin: '-96px 0px 0px 0px' },
      );
      this.io.observe(atc);
    }

    /* --------------------------------------------------------- state -- */
    applyPreset(preset) {
      const next = {};
      const size = this.sizeButtons.find((b) => preset.size && toId(b.dataset.size) === toId(preset.size));
      const colour = this.colourButtons.find((b) => preset.colour && toId(b.dataset.colour) === toId(preset.colour));
      const tier = this.tierButtons.find((b) => preset.qty && parseInt(b.dataset.qty, 10) === Number(preset.qty));
      if (size) next.size = size.dataset.size;
      if (colour) next.colour = colour.dataset.colour;
      if (tier) next.qty = parseInt(tier.dataset.qty, 10);
      if (Object.keys(next).length) this.set(next);
    }

    set(patch) {
      const picked = Boolean(patch.colour);
      if (picked) this.colourPicked = true;
      Object.assign(this.state, patch);
      this.render();
      if (picked) this.showColourSlide();
    }

    /** Swaps every colour photo layer (the colour slide and its thumb) to the picked colour. */
    renderPhoto() {
      if (!this.colourPicked) return;
      const colour = this.state.colour;
      const layers = [...this.querySelectorAll('[data-colour-photo]')];
      const has = layers.some((l) => l.dataset.colourPhoto === colour);
      layers.forEach((l) => {
        const on = l.dataset.colourPhoto === colour;
        l.classList.toggle('opacity-0', !on);
        l.setAttribute('aria-hidden', String(!on));
      });
      this.querySelectorAll('[data-colour-photo-base]').forEach((b) => {
        b.classList.toggle('opacity-0', has);
        b.setAttribute('aria-hidden', String(has));
      });
      // The colour slide's caption names the colour it now shows.
      const slide = this.gallery?.colourSlide;
      if (!slide || !has) return;
      const i = parseInt(slide.dataset.galleryColourSlide, 10);
      const thumb = this.gallery.thumbs[i];
      if (thumb?.dataset.colourCaption) {
        thumb.dataset.caption = thumb.dataset.colourCaption.replace('[colour]', colour);
        if (this.gallery.current() === i && this.gallery.caption) this.gallery.caption.textContent = thumb.dataset.caption;
      }
    }

    /** Turns the gallery to the colour slide, so the pick is seen at once. */
    showColourSlide() {
      const slide = this.gallery?.colourSlide;
      if (!slide || !this.querySelector(`[data-colour-photo="${CSS.escape(this.state.colour)}"]`)) return;
      const { strip } = this.gallery;
      const i = parseInt(slide.dataset.galleryColourSlide, 10);
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      strip.scrollTo({ left: i * strip.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
    }

    /** The variant for the current colour and size; before a size is chosen, the colour's first available size prices the tiers. */
    variant() {
      const matches = this.variants.filter((v) => {
        if (this.colourIndex >= 0 && this.state.colour && v.options[this.colourIndex] !== this.state.colour) return false;
        if (this.sizeIndex >= 0 && this.state.size && v.options[this.sizeIndex] !== this.state.size) return false;
        return true;
      });
      if (this.state.size || this.sizeIndex < 0) return matches[0] || null;
      return matches.find((v) => v.available) || matches[0] || null;
    }

    tier() {
      return this.tierButtons.find((b) => parseInt(b.dataset.qty, 10) === this.state.qty) || this.tierButtons[0];
    }

    render() {
      const { colour, size, qty } = this.state;
      const fmt = (cents) => formatMoney(cents, this.money);

      this.colourButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.colour === colour)));
      const colourName = this.querySelector('[data-colour-name]');
      if (colourName && colour) colourName.textContent = colour;
      this.renderPhoto();
      this.sizeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.size === size)));

      const variant = this.variant();
      const price = variant?.price ?? 0;

      this.tierButtons.forEach((b) => {
        const q = parseInt(b.dataset.qty, 10);
        const discount = parseInt(b.dataset.discount || '0', 10);
        b.setAttribute('aria-pressed', String(q === qty));
        const gross = price * q;
        const pct = gross > 0 ? Math.round((discount / gross) * 100) : 0;
        const totalEl = b.querySelector('[data-total]');
        if (totalEl) totalEl.textContent = fmt(Math.max(0, gross - discount));
        const save = b.querySelector('[data-save]');
        if (save) {
          save.textContent = `Save ${pct}%`;
          save.classList.toggle('hidden', pct <= 0);
        }
      });

      const tier = this.tier();
      const discount = parseInt(tier?.dataset.discount || '0', 10);
      const gross = price * qty;
      const total = Math.max(0, gross - discount);
      const per = Math.floor(total / Math.max(qty, 1));
      const pct = gross > 0 ? Math.round((discount / gross) * 100) : 0;

      this.querySelectorAll('[data-price-total], [data-submit-total], [data-bar-total]').forEach((el) => {
        el.textContent = fmt(total);
      });
      const perValue = this.querySelector('[data-price-per-value]');
      if (perValue) perValue.textContent = fmt(per);
      this.querySelector('[data-price-per]')?.classList.toggle('hidden', qty <= 1);

      const saving = this.querySelector('[data-saving]');
      if (saving) {
        saving.textContent =
          discount > 0
            ? (this.dataset.savingLine || '').replace('[pct]', String(pct))
            : this.dataset.deliveryLine || '';
      }

      const barLabel = this.querySelector('[data-bar-label]');
      if (barLabel) barLabel.textContent = [tier?.dataset.label, size && `Size ${size}`].filter(Boolean).join(' · ');

      const idInput = this.querySelector('[data-variant-id]');
      if (idInput && variant) idInput.value = String(variant.id);
      const qtyInput = this.querySelector('[data-quantity]');
      if (qtyInput) qtyInput.value = String(qty);

      // Sold out only once a size is chosen: before that the button invites a choice.
      const unavailable = Boolean(size) && (!variant || !variant.available);
      this.submits.forEach((button) => {
        if (button.getAttribute('aria-busy') !== 'true') button.disabled = unavailable;
        const label = button.querySelector('[data-submit-label]');
        if (label) label.textContent = unavailable ? this.dataset.soldOutLabel || 'Sold out' : this.dataset.ctaLabel || 'Add to cart';
      });
    }

    async onSubmit(event) {
      event.preventDefault();
      const { size, qty, colour } = this.state;

      if (this.sizeIndex >= 0 && this.sizeButtons.length && !size) {
        window.hsToast?.({ title: this.dataset.sizeError || 'Choose a size first', tone: 'error' });
        this.querySelector('[data-size-fieldset]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }

      const variant = this.variant();
      if (!variant) return;

      this.submits.forEach((b) => {
        b.disabled = true;
        b.setAttribute('aria-busy', 'true');
      });
      try {
        const root = window.Shopify?.routes?.root || '/';
        const data = this.form ? new FormData(this.form) : new FormData();
        data.set('id', variant.id);
        data.set('quantity', qty);
        const response = await fetch(`${root}cart/add.js`, {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: data,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.description || result.message || 'Could not add to cart');

        const cart = await fetch(`${root}cart.js`).then((r) => r.json());
        document.dispatchEvent(new CustomEvent('hs:cart-updated', { detail: { itemCount: cart.item_count, cart } }));

        window.hsToast?.({
          title: `${this.tier()?.dataset.label || 'Socks'} ${this.dataset.addedSuffix || 'added'}`,
          description: [size && `Size ${size}`, colour].filter(Boolean).join(' · '),
          action: { label: 'View cart', href: this.dataset.cartUrl || '/cart' },
          tone: 'success',
        });
      } catch (error) {
        window.hsToast?.({ title: 'Not added', description: error.message, tone: 'error' });
      } finally {
        this.submits.forEach((b) => b.removeAttribute('aria-busy'));
        this.render();
      }
    }
  }

  if (!customElements.get('hs-product')) customElements.define('hs-product', HSProduct);

  /*
   * A link that preselects the panel ("Take three pairs"). hs-buy.js registers
   * the same delegate on pages with a buy block; only add it when that script
   * is absent, so one click never dispatches the preset twice.
   */
  if (!customElements.get('hs-buy')) {
    document.addEventListener('click', (event) => {
      const link = event.target.closest('[data-buy-preset]');
      if (!link || customElements.get('hs-buy')) return;
      try {
        window.dispatchEvent(new CustomEvent(PRESET_EVENT, { detail: JSON.parse(link.dataset.buyPreset) }));
      } catch {
        /* a malformed preset is just a link */
      }
    });
  }
})();
