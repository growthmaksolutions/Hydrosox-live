/**
 * Predictive search on /search.
 *
 * Suggestions come from Shopify's /search/suggest endpoint rendered through
 * the predictive-search section, so every title, price and URL on screen was
 * produced by Liquid. This file only debounces typing, aborts a request a
 * newer keystroke has made stale, shows/hides the panel and moves focus.
 * The form underneath is a real GET to /search: Enter always searches.
 *
 * Hooks: <hs-search> › [data-search-input], [data-search-body] (data-open).
 */
(() => {
  const DEBOUNCE_MS = 220;
  const MIN_CHARS = 2;

  class HSSearch extends HTMLElement {
    connectedCallback() {
      this.input = this.querySelector('[data-search-input]');
      this.body = this.querySelector('[data-search-body]');
      if (!this.input || !this.body) return;

      this.input.addEventListener('input', () => this.schedule(this.input.value.trim()));
      this.input.addEventListener('focus', () => {
        if (this.body.innerHTML.trim()) this.setOpen(true);
      });
      this.addEventListener('keydown', (e) => this.onKeydown(e));
      document.addEventListener('click', (e) => {
        if (!this.contains(e.target)) this.setOpen(false);
      });
    }

    schedule(term) {
      clearTimeout(this.timer);
      if (term.length < MIN_CHARS) {
        this.reset();
        return;
      }
      this.timer = setTimeout(() => this.fetch(term), DEBOUNCE_MS);
    }

    async fetch(term) {
      // A newer keystroke invalidates an in-flight request; otherwise the
      // slower of two responses can land last and show results for old input.
      this.controller?.abort();
      this.controller = new AbortController();
      const root = window.Shopify?.routes?.root || '/';
      const params = new URLSearchParams({
        q: term,
        'resources[type]': 'product,page,article',
        'resources[limit]': '4',
        'resources[options][unavailable_products]': 'last',
        section_id: 'predictive-search',
      });
      this.setAttribute('aria-busy', 'true');
      try {
        const res = await fetch(`${root}search/suggest?${params}`, { signal: this.controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
        const results = doc.querySelector('[data-search-results]');
        if (results) {
          this.body.innerHTML = results.innerHTML;
          this.setOpen(Boolean(results.innerHTML.trim()));
        }
      } catch (err) {
        // An abort is the expected path. Anything else leaves the form working.
        if (err.name !== 'AbortError') this.setOpen(false);
      } finally {
        this.removeAttribute('aria-busy');
      }
    }

    reset() {
      this.controller?.abort();
      this.body.innerHTML = '';
      this.setOpen(false);
    }

    setOpen(open) {
      this.body.dataset.open = String(open);
      this.input.setAttribute('aria-expanded', String(open));
    }

    onKeydown(e) {
      if (e.key === 'Escape') {
        this.setOpen(false);
        this.input.focus();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const links = [...this.body.querySelectorAll('a')];
      if (!links.length || this.body.dataset.open !== 'true') return;
      const i = links.indexOf(document.activeElement);
      e.preventDefault();
      if (e.key === 'ArrowDown') links[Math.min(i + 1, links.length - 1)].focus();
      else if (i <= 0) this.input.focus();
      else links[i - 1].focus();
    }
  }

  if (!customElements.get('hs-search')) customElements.define('hs-search', HSSearch);
})();
