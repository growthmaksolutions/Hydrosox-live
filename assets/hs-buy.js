/**
 * <hs-buy> — colour, size and quantity-tier selection, live prices, and a real
 * add to cart. Port of the redesign's <BuyWidget/> state, wired to Shopify.
 *
 * Markup contract (all data attributes, so classes can change freely):
 *   [data-variants]            JSON: [{ id, available, price, options }]
 *   [data-colour]              colour buttons, value = option value
 *   [data-size]                size buttons, value = option value
 *   [data-tier]                tier buttons: data-qty, data-discount (pence), data-label
 *   [data-per] [data-total] [data-save]   inside each tier
 *   [data-colour-name]         the colour legend's live value
 *   [data-variant-id] [data-quantity]     the form's hidden inputs
 *   [data-submit] [data-submit-label] [data-submit-total]
 *   [data-size-fieldset]       scrolled to when no size is chosen
 *   [data-colour-photo-base] [data-colour-photo=value]   stacked photo layers:
 *                              the page's own photo until a colour is picked,
 *                              then that colour's pack shot (if it has one)
 *   data-choice-on / data-choice-off on the host: the two class strings of the
 *   reference's choice() control.
 *
 * Presets: ?size=m&qty=3&colour=white, and the `hydrosox:buy-preset` window
 * event ({ size, colour, qty }) a link elsewhere on the page can dispatch.
 *
 * Prices: total = variant price × qty − tier discount; per pair is rounded DOWN
 * in whole pence (the reference's perPair); saving % = discount / gross.
 */
const BUY_PRESET_EVENT = 'hydrosox:buy-preset';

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

class HSBuy extends HTMLElement {
  connectedCallback() {
    try {
      this.variants = JSON.parse(this.querySelector('[data-variants]')?.textContent || '[]');
    } catch {
      this.variants = [];
    }
    this.money = this.dataset.moneyFormat;
    this.colourIndex = parseInt(this.dataset.colourIndex || '0', 10) - 1;
    this.sizeIndex = parseInt(this.dataset.sizeIndex || '0', 10) - 1;
    this.on = (this.dataset.choiceOn || '').split(/\s+/).filter(Boolean);
    this.off = (this.dataset.choiceOff || '').split(/\s+/).filter(Boolean);

    this.colourButtons = [...this.querySelectorAll('[data-colour]')];
    this.sizeButtons = [...this.querySelectorAll('[data-size]')];
    this.tierButtons = [...this.querySelectorAll('[data-tier]')];
    this.form = this.querySelector('[data-buy-form]');
    this.submit = this.querySelector('[data-submit]');

    this.state = {
      colour: this.colourButtons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.colour ?? null,
      size: null,
      qty: parseInt(this.tierButtons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.qty || '1', 10),
    };
    this.submitLabel = this.querySelector('[data-submit-label]')?.textContent.trim() || '';

    this.colourButtons.forEach((b) => b.addEventListener('click', () => this.set({ colour: b.dataset.colour })));
    this.sizeButtons.forEach((b) => b.addEventListener('click', () => this.set({ size: b.dataset.size })));
    this.tierButtons.forEach((b) => b.addEventListener('click', () => this.set({ qty: parseInt(b.dataset.qty, 10) })));
    this.form?.addEventListener('submit', (event) => this.onSubmit(event));

    const params = new URLSearchParams(window.location.search);
    this.applyPreset({
      size: params.get('size') ?? undefined,
      colour: params.get('colour') ?? undefined,
      qty: Number(params.get('qty')) || undefined,
    });
    this.onPreset = (event) => this.applyPreset(event.detail || {});
    window.addEventListener(BUY_PRESET_EVENT, this.onPreset);

    this.render();
  }

  disconnectedCallback() {
    window.removeEventListener(BUY_PRESET_EVENT, this.onPreset);
  }

  /** Applies whatever in the preset is valid and ignores the rest. */
  applyPreset(preset) {
    const next = {};
    const size = this.sizeButtons.find((b) => preset.size && (toId(b.dataset.size) === toId(preset.size)));
    const colour = this.colourButtons.find((b) => preset.colour && toId(b.dataset.colour) === toId(preset.colour));
    const tier = this.tierButtons.find((b) => preset.qty && parseInt(b.dataset.qty, 10) === Number(preset.qty));
    if (size) next.size = size.dataset.size;
    if (colour) next.colour = colour.dataset.colour;
    if (tier) next.qty = parseInt(tier.dataset.qty, 10);
    if (Object.keys(next).length) this.set(next);
  }

  set(patch) {
    if (patch.colour) this.colourPicked = true;
    Object.assign(this.state, patch);
    this.render();
  }

  /** Cross-fades the photo tile to the chosen colour's pack shot. */
  renderPhoto() {
    const base = this.querySelector('[data-colour-photo-base]');
    const layers = [...this.querySelectorAll('[data-colour-photo]')];
    const shown = this.colourPicked ? layers.find((l) => l.dataset.colourPhoto === this.state.colour) : null;
    layers.forEach((l) => {
      l.classList.toggle('opacity-0', l !== shown);
      l.setAttribute('aria-hidden', String(l !== shown));
    });
    if (base) {
      base.classList.toggle('opacity-0', Boolean(shown));
      base.setAttribute('aria-hidden', String(Boolean(shown)));
    }
  }

  /** The variant for the current colour and size. Before a size is chosen, the first size of that colour prices the tiers. */
  variant() {
    const matches = this.variants.filter((v) => {
      if (this.colourIndex >= 0 && this.state.colour && v.options[this.colourIndex] !== this.state.colour) return false;
      if (this.sizeIndex >= 0 && this.state.size && v.options[this.sizeIndex] !== this.state.size) return false;
      return true;
    });
    if (this.state.size || this.sizeIndex < 0) return matches[0] || null;
    return matches.find((v) => v.available) || matches[0] || null;
  }

  choice(button, active) {
    button.setAttribute('aria-pressed', String(active));
    button.classList.remove(...(active ? this.off : this.on));
    button.classList.add(...(active ? this.on : this.off));
  }

  render() {
    const { colour, size, qty } = this.state;

    this.colourButtons.forEach((b) => {
      const active = b.dataset.colour === colour;
      this.choice(b, active);
      const label = b.querySelector('[data-choice-label]');
      label?.classList.toggle('font-semibold', active);
      label?.classList.toggle('text-ink', active);
      label?.classList.toggle('text-grey', !active);
    });
    const colourName = this.querySelector('[data-colour-name]');
    if (colourName && colour) colourName.textContent = colour;
    this.renderPhoto();

    this.sizeButtons.forEach((b) => this.choice(b, b.dataset.size === size));

    const variant = this.variant();
    const price = variant?.price ?? 0;

    this.tierButtons.forEach((b) => {
      const q = parseInt(b.dataset.qty, 10);
      const discount = parseInt(b.dataset.discount || '0', 10);
      const active = q === qty;
      this.choice(b, active);

      const tick = b.querySelector('[data-tick]');
      tick?.classList.toggle('bg-blue', active);
      tick?.classList.toggle('text-paper', active);
      tick?.classList.toggle('bg-paper', !active);
      tick?.classList.toggle('ring-1', !active);
      tick?.classList.toggle('ring-hairline-strong', !active);
      tick?.classList.toggle('ring-inset', !active);
      b.querySelector('[data-tick-icon]')?.classList.toggle('hidden', !active);

      const gross = price * q;
      const total = Math.max(0, gross - discount);
      const per = Math.floor(total / q);
      const pct = gross > 0 ? Math.round((discount / gross) * 100) : 0;

      const save = b.querySelector('[data-save]');
      if (save) {
        save.textContent = `Save ${pct}%`;
        save.classList.toggle('hidden', pct <= 0);
        save.classList.toggle('bg-paper', active);
        save.classList.toggle('bg-blue-wash', !active);
      }
      const perEl = b.querySelector('[data-per]');
      if (perEl) perEl.textContent = formatMoney(per, this.money);
      const totalEl = b.querySelector('[data-total]');
      if (totalEl) totalEl.textContent = formatMoney(total, this.money);
    });

    const tier = this.tierButtons.find((b) => parseInt(b.dataset.qty, 10) === qty) || this.tierButtons[0];
    const discount = parseInt(tier?.dataset.discount || '0', 10);
    const total = Math.max(0, price * qty - discount);

    const idInput = this.querySelector('[data-variant-id]');
    if (idInput && variant) idInput.value = String(variant.id);
    const qtyInput = this.querySelector('[data-quantity]');
    if (qtyInput) qtyInput.value = String(qty);

    const totalEl = this.querySelector('[data-submit-total]');
    if (totalEl) totalEl.textContent = formatMoney(total, this.money);

    // Sold out only once a size is chosen: before that, the tiers are priced
    // from the colour's first available size and the button still invites a choice.
    const unavailable = Boolean(size) && (!variant || !variant.available);
    if (this.submit) this.submit.disabled = unavailable;
    const label = this.querySelector('[data-submit-label]');
    if (label) label.textContent = unavailable ? 'Sold out' : this.submitLabel;
  }

  /**
   * The form's own fields, so anything an app adds to it (a selling plan,
   * line-item properties) reaches the cart, with the chosen variant and
   * quantity written over the hidden inputs.
   */
  formData(id, quantity) {
    const data = this.form ? new FormData(this.form) : new FormData();
    data.set('id', id);
    data.set('quantity', quantity);
    return data;
  }

  async onSubmit(event) {
    event.preventDefault();
    const { size, qty, colour } = this.state;

    if (this.sizeIndex >= 0 && !size) {
      window.hsToast?.({ title: this.dataset.sizeError || 'Choose a size first', tone: 'error' });
      this.querySelector('[data-size-fieldset]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }

    const variant = this.variant();
    if (!variant) return;

    this.submit.disabled = true;
    this.submit.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch(`${window.Shopify?.routes?.root || '/'}cart/add.js`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: this.formData(variant.id, qty),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.description || result.message || 'Could not add to cart');

      const cart = await fetch(`${window.Shopify?.routes?.root || '/'}cart.js`).then((r) => r.json());
      document.dispatchEvent(new CustomEvent('hs:cart-updated', { detail: { itemCount: cart.item_count, cart } }));

      const tier = this.tierButtons.find((b) => parseInt(b.dataset.qty, 10) === qty);
      window.hsToast?.({
        title: `${tier?.dataset.label || 'Socks'} ${this.dataset.addedSuffix || 'added to your cart'}`,
        description: [size && `Size ${size}`, colour].filter(Boolean).join(' · '),
        action: { label: 'View cart', href: this.dataset.cartUrl || '/cart' },
        tone: 'success',
      });
    } catch (error) {
      window.hsToast?.({ title: 'Not added', description: error.message, tone: 'error' });
    } finally {
      this.submit.removeAttribute('aria-busy');
      this.render();
    }
  }
}

if (!customElements.get('hs-buy')) customElements.define('hs-buy', HSBuy);

/** A link that also preselects the buy block ("Take three pairs"). Works as a plain #buy link without JS. */
document.addEventListener('click', (event) => {
  const link = event.target.closest('[data-buy-preset]');
  if (!link) return;
  try {
    const detail = JSON.parse(link.dataset.buyPreset);
    window.dispatchEvent(new CustomEvent(BUY_PRESET_EVENT, { detail }));
  } catch {
    /* a malformed preset is just a link */
  }
});
