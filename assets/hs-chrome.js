/**
 * Site chrome behaviour — the parts of the redesign's client components that
 * live on every page:
 *
 *   header drawer   <SiteHeader/>: open/close, body scroll lock with scrollbar
 *                   compensation, Escape, one disclosure open at a time,
 *                   closed drawer forgets which group was open
 *   dialogs         [data-dialog-open] / [data-dialog-close] for native <dialog>
 *   toasts          window.hsToast() — the redesign's sonner toasts
 *   sticky buy bar  <StickyBuyBar/>: shows once #buy has been scrolled past
 *   whatsapp        <WhatsAppButton/>: hidden over the first screen
 *   cart count      header badge follows /cart/add.js from anywhere on the page
 *
 * Plain functions, no framework. Every selector is a data attribute so markup
 * classes can change without touching this file.
 */
(() => {
  /* ------------------------------------------------------------ drawer -- */
  const drawer = document.querySelector('[data-drawer]');
  const opener = document.querySelector('[data-drawer-open]');

  if (drawer && opener) {
    const panel = drawer.querySelector('[data-drawer-panel]');
    const overlay = drawer.querySelector('[data-drawer-overlay]');
    const disclosures = [...drawer.querySelectorAll('[data-disclosure]')];
    let open = false;
    let previousOverflow = '';
    let previousPadding = '';

    const setDisclosure = (button, expanded) => {
      const target = document.getElementById(button.getAttribute('aria-controls'));
      button.setAttribute('aria-expanded', String(expanded));
      button.setAttribute('aria-label', expanded ? button.dataset.labelHide : button.dataset.labelShow);
      button.querySelector('svg')?.classList.toggle('rotate-180', expanded);
      if (!target) return;
      target.classList.toggle('visible', expanded);
      target.classList.toggle('invisible', !expanded);
      target.classList.toggle('grid-rows-[1fr]', expanded);
      target.classList.toggle('grid-rows-[0fr]', !expanded);
      target.classList.toggle('opacity-100', expanded);
      target.classList.toggle('opacity-0', !expanded);
      // Collapsed links leave the tab order, not just the screen.
      target.querySelectorAll('a').forEach((link) => {
        if (expanded) link.removeAttribute('tabindex');
        else link.setAttribute('tabindex', '-1');
      });
    };

    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    const setOpen = (next) => {
      if (next === open) return;
      open = next;

      drawer.classList.toggle('visible', open);
      drawer.classList.toggle('invisible', !open);
      drawer.setAttribute('aria-hidden', String(!open));
      overlay?.classList.toggle('opacity-100', open);
      overlay?.classList.toggle('opacity-0', !open);
      panel?.classList.toggle('translate-x-0', open);
      panel?.classList.toggle('translate-x-full', !open);
      if (open) panel?.setAttribute('aria-modal', 'true');
      else panel?.removeAttribute('aria-modal');
      opener.setAttribute('aria-expanded', String(open));

      // Locked on <html>: with html's `overflow-x: clip`, body's overflow no
      // longer reaches the viewport, so a body lock let the page scroll.
      const html = document.documentElement;
      if (open) {
        const scrollbar = window.innerWidth - html.clientWidth;
        previousOverflow = html.style.overflow;
        previousPadding = html.style.scrollbarGutter;
        html.style.overflow = 'hidden';
        if (scrollbar > 0) html.style.scrollbarGutter = 'stable';
        document.addEventListener('keydown', onKeyDown);
        panel?.querySelector('[data-drawer-close]')?.focus({ preventScroll: true });
      } else {
        html.style.overflow = previousOverflow;
        html.style.scrollbarGutter = previousPadding;
        document.removeEventListener('keydown', onKeyDown);
        // A closed drawer forgets which group was disclosed.
        disclosures.forEach((button) => setDisclosure(button, false));
        opener.focus({ preventScroll: true });
      }
    };

    opener.addEventListener('click', () => setOpen(true));
    drawer.querySelectorAll('[data-drawer-close], [data-drawer-link]').forEach((el) => {
      el.addEventListener('click', () => setOpen(false));
    });

    // One group at a time: opening one closes the others.
    disclosures.forEach((button) => {
      button.addEventListener('click', () => {
        const expanded = button.getAttribute('aria-expanded') !== 'true';
        disclosures.forEach((other) => other !== button && setDisclosure(other, false));
        setDisclosure(button, expanded);
      });
    });

    // Leaving the mobile layout with the drawer open must not leave the body locked.
    window.matchMedia('(min-width: 64rem)').addEventListener('change', (event) => {
      if (event.matches) setOpen(false);
    });
  }

  /* ----------------------------------------------------------- dialogs -- */
  /*
   * Native <dialog> overlays (size guide). Opened by any element with
   * data-dialog-open="<id>", closed by data-dialog-close inside it or Escape
   * (the browser's own). The opener gets focus back on close.
   */
  document.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-dialog-open]');
    if (opener) {
      const dialog = document.getElementById(opener.dataset.dialogOpen);
      if (dialog?.showModal) {
        dialog.showModal();
        dialog.addEventListener('close', () => opener.focus({ preventScroll: true }), { once: true });
      }
      return;
    }
    const closer = event.target.closest('[data-dialog-close]');
    if (closer) closer.closest('dialog')?.close();
  });

  /* ------------------------------------------------------------ toasts -- */
  /*
   * The theme's stand-in for the redesign's Sonner toaster: bottom-right, a
   * close button, gone after five seconds. window.hsToast({ title,
   * description, action: { label, href }, tone: 'success' | 'error' }).
   */
  let region;
  window.hsToast = ({ title, description, action, tone } = {}) => {
    if (!region) {
      region = document.createElement('section');
      region.setAttribute('aria-label', 'Notifications');
      region.setAttribute('aria-live', 'polite');
      region.className =
        'pointer-events-none fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[150] flex w-[min(22rem,calc(100%-2rem))] flex-col gap-2 sm:right-6';
      document.body.appendChild(region);
    }
    const toast = document.createElement('div');
    toast.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    toast.className =
      'pointer-events-auto tile flex translate-y-2 items-start gap-3 bg-paper p-4 opacity-0 shadow-float ring-1 ring-hairline/60 transition-[opacity,translate] duration-250 ease-out';

    const body = document.createElement('div');
    body.className = 'min-w-0 flex-1';
    const heading = document.createElement('p');
    heading.className = `type-small-body font-semibold ${tone === 'error' ? 'text-ink' : 'text-ink'}`;
    heading.textContent = title || '';
    body.appendChild(heading);
    if (description) {
      const text = document.createElement('p');
      text.className = 'type-caption mt-0.5 font-normal text-pretty text-grey';
      text.textContent = description;
      body.appendChild(text);
    }
    if (action?.href) {
      const link = document.createElement('a');
      link.href = action.href;
      link.className =
        'type-caption mt-2 inline-flex font-semibold text-blue-deep underline-offset-4 [@media(hover:hover)_and_(pointer:fine)]:hover:underline';
      link.textContent = action.label;
      body.appendChild(link);
    }
    toast.appendChild(body);

    const close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.className =
      '-m-1 grid size-8 shrink-0 place-items-center rounded-full text-grey transition-colors duration-160 ease-out hover:bg-wash hover:text-ink';
    close.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
    toast.appendChild(close);

    const dismiss = () => {
      toast.classList.add('opacity-0', 'translate-y-2');
      toast.classList.remove('opacity-100', 'translate-y-0');
      setTimeout(() => toast.remove(), 260);
    };
    close.addEventListener('click', dismiss);
    region.appendChild(toast);
    requestAnimationFrame(() => {
      toast.classList.remove('opacity-0', 'translate-y-2');
      toast.classList.add('opacity-100', 'translate-y-0');
    });
    setTimeout(dismiss, 5000);
  };

  /* --------------------------------------------------- looping clips -- */
  /* Reduced motion: a looping proof clip never plays; its poster stands in. */
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('video[data-loop-clip]').forEach((video) => {
      video.removeAttribute('autoplay');
      video.pause();
      video.preload = 'none';
    });
  }

  /* --------------------------------------------------- sticky buy bar -- */
  /*
   * Shown once the buy block has been scrolled PAST (out of view and above
   * the viewport) — out of view and below is the hero, where it stays parked.
   * Parked again as soon as the footer comes into view, so it never sits on
   * the footer's last row (legal links, company line); the header keeps its
   * own buy button there.
   * Mirrors the state onto <html data-sticky-bar> for the WhatsApp button.
   */
  const buyBar = document.querySelector('[data-sticky-buybar]');
  const watched = buyBar && document.querySelector(buyBar.dataset.watch || '#buy');
  if (buyBar && watched) {
    /*
     * Read from positions on scroll rather than an IntersectionObserver: an
     * observer only reports crossings, so a jump from the hero to below the
     * buy block (an anchor link, a fling) never fired and the bar stayed
     * parked.
     */
    const footer = document.querySelector('[data-site-footer]');
    let frame = 0;
    const update = () => {
      frame = 0;
      const passed = watched.getBoundingClientRect().bottom < 96;
      const atFooter = !!footer && footer.getBoundingClientRect().top < window.innerHeight;
      const shown = String(passed && !atFooter);
      if (buyBar.dataset.shown === shown) return;
      buyBar.dataset.shown = shown;
      buyBar.inert = shown !== 'true';
      document.documentElement.dataset.stickyBar = shown;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
  }

  /* --------------------------------------------------- whatsapp button -- */
  /* Hidden over the first screen, where it sat on top of the hero CTA. */
  const whatsapp = document.querySelector('[data-whatsapp]');
  if (whatsapp) {
    const onScroll = () => {
      const shown = window.scrollY > window.innerHeight * 0.6;
      if (whatsapp.dataset.shown === String(shown)) return;
      whatsapp.dataset.shown = String(shown);
      if (shown) whatsapp.removeAttribute('tabindex');
      else whatsapp.setAttribute('tabindex', '-1');
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* -------------------------------------------------------- cart count -- */
  /*
   * Any add-to-cart on the page dispatches `hs:cart-updated` with the cart's
   * new item count (see hs-buy.js). The badge listens rather than being
   * re-rendered, so the header stays static HTML.
   */
  document.addEventListener('hs:cart-updated', (event) => {
    const count = Number(event.detail?.itemCount ?? 0);
    document.querySelectorAll('[data-cart-count]').forEach((badge) => {
      badge.textContent = String(count);
      badge.classList.toggle('hidden', count === 0);
    });
    document.querySelectorAll('[data-cart-link]').forEach((link) => {
      link.setAttribute('aria-label', count > 0 ? `Cart, ${count} item${count === 1 ? '' : 's'}` : 'Cart');
    });
  });
})();
