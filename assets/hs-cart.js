/**
 * Cart drawer and cart page.
 *
 * Every mutation goes through Shopify's cart AJAX endpoints and asks for the
 * cart sections back in the same round trip (Section Rendering API), so the
 * markup that lands is what Liquid would render on a full page load. This
 * file never computes a price, a total or a discount — it only swaps in what
 * the server wrote, which is what stops the drawer drifting from checkout.
 *
 * Hooks (data attributes, so classes can change freely):
 *   [data-cart-swap="<section id>"]  region replaced after a change; carries
 *                                    data-cart-item-count. NOT data-cart-count:
 *                                    that is the header badge, whose text
 *                                    hs-chrome.js overwrites with the count —
 *                                    on a region it wiped the whole cart.
 *   [data-cart-stepper]              per-line /cart/change form (− / +)
 *   [data-cart-remove][data-line]    remove link (url_to_remove without JS)
 *   [data-cart-note]                 order note textarea
 *   [data-cart-close]                closes the drawer
 *   [data-cart-bypass]               a /cart link that must navigate
 *
 * Events:
 *   listens  `hs:cart-updated` (from hs-buy.js / any add) → silent refresh
 *   emits    `hs:cart-updated` { itemCount, source: 'cart' } after its own
 *            changes, so hs-chrome.js repaints the header badge
 *
 * Adds made by the buy block are confirmed with the redesign's toast, whose
 * "View cart" link is a /cart link — so it opens this drawer. The drawer does
 * not pop open by itself after an add.
 *
 * With this file absent the bag icon is a link to /cart and every control is
 * a real form, so the cart still works one page load at a time.
 */
(() => {
  // The cart page and the drawer may both load this file; run once.
  if (window.__hsCart) return;
  window.__hsCart = true;

  const root = () => window.Shopify?.routes?.root || '/';
  const swapRegions = () => [...document.querySelectorAll('[data-cart-swap]')];
  const sectionIds = () => [...new Set(swapRegions().map((el) => el.dataset.cartSwap))];
  const drawer = document.querySelector('hs-cart-drawer');
  let pending = 0;

  /* ------------------------------------------------------------ swapping -- */

  function swap(sections) {
    if (!sections) return null;
    let count = null;
    swapRegions().forEach((region) => {
      const html = sections[region.dataset.cartSwap];
      if (!html) return;
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const fresh = doc.querySelector(`[data-cart-swap="${region.dataset.cartSwap}"]`);
      if (!fresh) return;
      region.innerHTML = fresh.innerHTML;
      region.dataset.cartItemCount = fresh.dataset.cartItemCount;
      count = Number(fresh.dataset.cartItemCount);
    });
    return count;
  }

  function emit(itemCount) {
    if (itemCount === null || Number.isNaN(itemCount)) return;
    document.dispatchEvent(new CustomEvent('hs:cart-updated', { detail: { itemCount, source: 'cart' } }));
  }

  function announce(text) {
    const status = document.querySelector('[data-cart-status]');
    if (status && text) status.textContent = text;
  }

  function setBusy(busy) {
    pending += busy ? 1 : -1;
    swapRegions().forEach((region) => {
      region.toggleAttribute('aria-busy', pending > 0);
      region.classList.toggle('opacity-60', pending > 0);
      region.classList.toggle('transition-opacity', true);
    });
  }

  /*
   * Pull the cart sections fresh. Section rendering is a plain GET and is not
   * throttled with the cart mutation endpoints, so this works precisely when
   * they are refusing.
   */
  async function resync() {
    const ids = sectionIds();
    if (!ids.length) return null;
    const res = await fetch(`${root()}?sections=${ids.join(',')}`);
    if (!res.ok) throw new Error(String(res.status));
    return swap(await res.json());
  }

  async function post(path, payload) {
    setBusy(true);
    try {
      const send = () =>
        fetch(`${root()}${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ ...payload, sections: sectionIds().join(',') }),
        });
      let res = await send();
      /*
       * Shopify rate-limits the cart endpoints, and stepping a quantity up
       * quickly hits the limit in ordinary use. One paced retry clears a burst
       * limit almost every time.
       */
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 1500));
        res = await send();
      }
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (res.ok && data) {
        const count = swap(data.sections);
        emit(count ?? data.item_count);
        announce(drawer?.dataset.updatedLabel || 'Cart updated');
        return data;
      }
      // Failed: show the server's real cart rather than stale numbers, and say so.
      emit(await resync());
      const message = data?.description || data?.message || drawer?.dataset.errorLabel;
      announce(message || 'The cart could not be updated just now — please try again.');
      window.hsToast?.({ title: message || 'The cart could not be updated', tone: 'error' });
      return null;
    } catch {
      // Network gone or the resync failed: the reload is the last resort.
      window.location.reload();
      return null;
    } finally {
      setBusy(false);
    }
  }

  /* ------------------------------------------------------ line controls -- */

  // Delegated from the document: every row, now and after any swap.
  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('[data-cart-stepper]')) return;
    const line = form.querySelector('[name="line"]')?.value;
    const quantity = event.submitter?.value;
    if (line === undefined || quantity === undefined) return; // let the form post
    event.preventDefault();
    post('cart/change.js', { line: Number(line), quantity: Math.max(0, Number(quantity)) });
  });

  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-cart-remove]');
    if (!link) return;
    event.preventDefault();
    post('cart/change.js', { line: Number(link.dataset.line), quantity: 0 });
  });

  document.addEventListener('change', (event) => {
    const note = event.target.closest?.('[data-cart-note]');
    if (!note) return;
    fetch(`${root()}cart/update.js`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ note: note.value }),
    }).catch(() => {});
  });

  /* ------------------------------------------- adds from elsewhere -- */

  // hs-buy.js (and any other add) announces itself; refresh quietly.
  document.addEventListener('hs:cart-updated', (event) => {
    if (event.detail?.source === 'cart') return;
    resync().catch(() => {});
  });

  /*
   * A plain add-to-cart form anywhere on the page (a form posting to
   * /cart/add that no other script has handled) is added over AJAX and
   * confirmed with the same toast the buy block uses. hs-buy.js calls
   * preventDefault on its own form first, so it is never added twice.
   */
  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (event.defaultPrevented || !(form instanceof HTMLFormElement)) return;
    if (!/\/cart\/add(\?|$)/.test(form.getAttribute('action') || '')) return;
    event.preventDefault();

    const submit = form.querySelector('[type="submit"]');
    submit?.setAttribute('aria-busy', 'true');
    const body = new FormData(form);
    const ids = sectionIds();
    if (ids.length) body.append('sections', ids.join(','));
    try {
      const res = await fetch(`${root()}cart/add.js`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body,
      });
      const data = await res.json();
      if (!res.ok) {
        // A real refusal (sold out, over stock) comes with a readable description.
        window.hsToast?.({ title: 'Not added', description: data.description || data.message, tone: 'error' });
        return;
      }
      let count = swap(data.sections);
      if (count === null) {
        const cart = await fetch(`${root()}cart.js`).then((r) => r.json());
        count = cart.item_count;
      }
      emit(count);
      const added = drawer?.dataset.addedLabel || 'added to your cart';
      if (window.hsToast) {
        window.hsToast({
          title: `${data.product_title || 'Item'} ${added}`,
          action: { label: drawer?.dataset.viewLabel || 'View cart', href: `${root()}cart` },
        });
      } else {
        drawer?.open();
      }
    } catch {
      form.submit();
    } finally {
      submit?.removeAttribute('aria-busy');
    }
  });

  /* -------------------------------------------------------------- drawer -- */

  class HSCartDrawer extends HTMLElement {
    connectedCallback() {
      this.panel = this.querySelector('[data-cart-panel]');
      this.isOpen = false;
      this.onKeydown = (e) => {
        if (e.key === 'Escape') this.close();
      };
      this.onFocusIn = (e) => {
        if (this.isOpen && !this.contains(e.target)) this.querySelector('[data-cart-close]:not([tabindex="-1"])')?.focus();
      };

      this.addEventListener('click', (e) => {
        if (e.target.closest('[data-cart-close]')) {
          e.preventDefault();
          this.close();
        } else if (e.target.closest('[data-cart-close-link]')) {
          this.close();
        }
      });

      // The bag icon and any /cart link open the drawer, unless the merchant chose the page.
      if (this.dataset.cartType !== 'page') {
        document.addEventListener('click', (e) => {
          const link = e.target.closest('a[href]');
          if (!link || link.hasAttribute('data-cart-bypass')) return;
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          let url;
          try {
            url = new URL(link.href, window.location.href);
          } catch {
            return;
          }
          if (url.origin !== window.location.origin || !/\/cart\/?$/.test(url.pathname)) return;
          e.preventDefault();
          this.open();
        });
      }
    }

    open() {
      if (this.isOpen) return;
      this.isOpen = true;
      this.previousFocus = document.activeElement;
      this.dataset.open = 'true';
      this.setAttribute('aria-hidden', 'false');
      this.lockScroll();
      document.addEventListener('keydown', this.onKeydown);
      document.addEventListener('focusin', this.onFocusIn);
      this.querySelector('[data-cart-panel] [data-cart-close]')?.focus({ preventScroll: true });
    }

    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      this.dataset.open = 'false';
      this.setAttribute('aria-hidden', 'true');
      this.unlockScroll();
      document.removeEventListener('keydown', this.onKeydown);
      document.removeEventListener('focusin', this.onFocusIn);
      if (this.previousFocus instanceof HTMLElement) this.previousFocus.focus({ preventScroll: true });
    }

    /*
     * The lock goes on <html>, not <body>. The base styles give html
     * `overflow-x: clip`, and once html's overflow is not `visible` the
     * browser stops passing body's overflow to the viewport — so
     * `body { overflow: hidden }` locked nothing and the page scrolled behind
     * the open drawer. scrollbar-gutter keeps the scrollbar's width reserved,
     * so the page does not jump sideways when it disappears.
     */
    lockScroll() {
      const html = document.documentElement;
      this.prevOverflow = html.style.overflow;
      this.prevGutter = html.style.scrollbarGutter;
      const hasBar = window.innerWidth - html.clientWidth > 0;
      html.style.overflow = 'hidden';
      if (hasBar) html.style.scrollbarGutter = 'stable';
    }

    unlockScroll() {
      const html = document.documentElement;
      html.style.overflow = this.prevOverflow || '';
      html.style.scrollbarGutter = this.prevGutter || '';
    }
  }

  if (!customElements.get('hs-cart-drawer')) customElements.define('hs-cart-drawer', HSCartDrawer);
})();
