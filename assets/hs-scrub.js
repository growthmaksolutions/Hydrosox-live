/**
 * <hs-scrub> — the construction sequence, scrubbed against scroll.
 * Port of the redesign's <ConstructionSequence/>.
 *
 * Progress is the runway's scroll position from "top of runway at top of
 * viewport" (0) to "bottom of runway at bottom of viewport" (1) — the same
 * window motion's useScroll({ offset: ["start start", "end end"] }) measures.
 *
 *   · Frames load once the runway is within a viewport (rootMargin 100%).
 *   · Draws are coalesced into one rAF; a scroll event only records the target.
 *   · If the target frame has not arrived, the nearest earlier one is drawn,
 *     so scrubbing stays responsive while frames are still loading.
 *   · The canvas and rail fills are written directly; only the active layer
 *     changes classes, and only when it actually changes.
 *   · Reduced motion: the element is display:none (CSS) and this does nothing.
 */
class HSScrub extends HTMLElement {
  connectedCallback() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    this.canvas = this.querySelector('[data-scrub-canvas]');
    this.layers = [...this.querySelectorAll('[data-scrub-layer]')];
    this.fills = [...this.querySelectorAll('[data-scrub-fill]')];
    this.labels = [...this.querySelectorAll('[data-scrub-label]')];
    this.windows = this.layers.map((el) => [parseFloat(el.dataset.from) || 0, parseFloat(el.dataset.to) || 1]);

    this.count = parseInt(this.dataset.frameCount || '150', 10);
    this.frames = [];
    this.target = 0;
    this.drawn = -1;
    this.raf = 0;
    this.active = 0;

    this.onScroll = () => this.update();
    this.onResize = () => {
      this.drawn = -1;
      this.update();
    };
    window.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('resize', this.onResize);

    this.observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        this.observer.disconnect();
        this.load();
      },
      { rootMargin: '100% 0px 100% 0px' },
    );
    this.observer.observe(this);
    this.update();
  }

  disconnectedCallback() {
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onResize);
    this.observer?.disconnect();
    if (this.raf) cancelAnimationFrame(this.raf);
  }

  /** URL of frame n (1-indexed): the first frame's CDN URL with its number swapped. */
  frameUrl(n) {
    const first = this.dataset.frameName;
    const name = `${this.dataset.framePrefix}${String(n).padStart(3, '0')}.webp`;
    return this.dataset.frameUrl.replace(first, name);
  }

  load() {
    for (let i = 0; i < this.count; i += 1) {
      const img = new Image();
      img.decoding = 'async';
      img.src = this.frameUrl(i + 1);
      img.onload = () => {
        if (i === 0) {
          this.canvas.classList.remove('opacity-0');
          this.canvas.classList.add('opacity-100');
        }
        this.schedule();
      };
      this.frames.push(img);
    }
  }

  progress() {
    const rect = this.getBoundingClientRect();
    const travel = rect.height - window.innerHeight;
    if (travel <= 0) return rect.top <= 0 ? 1 : 0;
    return Math.min(1, Math.max(0, -rect.top / travel));
  }

  update() {
    const p = this.progress();
    this.target = Math.round(p * (this.count - 1));
    this.schedule();

    this.windows.forEach(([from, to], i) => {
      const fill = p <= from ? 0 : p >= to ? 1 : (p - from) / (to - from);
      if (this.fills[i]) this.fills[i].style.transform = `scaleX(${fill})`;
    });

    const found = this.windows.findIndex(([from, to]) => p >= from && p < to);
    const next = found === -1 ? this.windows.length - 1 : found;
    if (next !== this.active) this.setActive(next);
  }

  setActive(next) {
    this.active = next;
    const on = ['blur-0', 'relative', 'opacity-100'];
    const off = ['pointer-events-none', 'absolute', 'inset-0', 'translate-y-2', 'opacity-0', 'blur-[3px]'];
    this.layers.forEach((layer, i) => {
      const isActive = i === next;
      layer.classList.remove(...(isActive ? off : on));
      layer.classList.add(...(isActive ? on : off));
      if (isActive) layer.removeAttribute('aria-hidden');
      else layer.setAttribute('aria-hidden', 'true');
    });
    this.labels.forEach((label, i) => {
      label.classList.toggle('text-ink', i === next);
      label.classList.toggle('text-grey', i !== next);
    });
  }

  schedule() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.paint(this.target);
    });
  }

  paint(index) {
    let i = index;
    while (i >= 0 && !(this.frames[i]?.complete && this.frames[i].naturalWidth)) i -= 1;
    if (i < 0 || i === this.drawn) return;

    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.frames[i], 0, 0, w, h);
    this.drawn = i;
  }
}

if (!customElements.get('hs-scrub')) customElements.define('hs-scrub', HSScrub);
