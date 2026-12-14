/**
 * <hs-reel> — the product film player. Port of the redesign's <WetReel/>.
 *
 *   · One frame, an index beside it. Plays as a reel: each clip runs once and
 *     hands over to the next (no `loop`, which would never fire `ended`).
 *   · Nothing is fetched until the frame is within half a viewport, and then
 *     only the clip being watched. `src` is attached per clip as it is first
 *     opened; the <video> elements stay in the DOM so switching back is instant.
 *   · One clip of lookahead, armed by `playing` rather than by selection.
 *   · `preload` follows whether a source is attached.
 *   · Hover drives the frame only where hover is real, after 120ms of intent.
 *   · Reduced motion: starts paused on the poster, plays only when asked,
 *     stops at the end of that clip.
 */
class HSReel extends HTMLElement {
  connectedCallback() {
    this.videos = [...this.querySelectorAll('[data-reel-video]')];
    this.rows = [...this.querySelectorAll('[data-reel-row]')];
    if (!this.videos.length) return;

    this.frame = this.querySelector('[data-reel-frame]');
    this.toggle = this.querySelector('[data-reel-toggle]');
    this.live = this.querySelector('[data-reel-live]');
    this.active = 0;
    this.playing = false;
    this.loaded = new Set();
    this.hoverTimer = null;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.canHover = window.matchMedia('(hover: hover) and (pointer: fine)');

    this.videos.forEach((video, i) => {
      video.addEventListener('ended', () => this.handleEnded(i));
      video.addEventListener('playing', () => this.handlePlaying(i));
    });

    this.rows.forEach((row, i) => {
      row.addEventListener('click', () => this.select(i));
      row.addEventListener('focus', () => this.select(i));
      row.addEventListener('mouseenter', () => this.hoverEnter(i));
      row.addEventListener('mouseleave', () => this.hoverLeave());
    });

    this.toggle?.addEventListener('click', () => {
      this.load(this.active);
      this.setPlaying(!this.playing);
    });

    // Arm on approach, stand down on the way past.
    this.observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          this.load(0);
          if (!this.reduced.matches) this.setPlaying(true);
        } else {
          this.setPlaying(false);
        }
      },
      { rootMargin: '50% 0px 50% 0px' },
    );
    this.observer.observe(this.frame || this);
  }

  disconnectedCallback() {
    this.observer?.disconnect();
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
  }

  load(index) {
    if (this.loaded.has(index)) return;
    const video = this.videos[index];
    if (!video?.dataset.src) return;
    this.loaded.add(index);
    video.preload = 'auto';
    video.src = video.dataset.src;
  }

  setPlaying(next) {
    this.playing = next;
    this.sync();
    if (!this.toggle) return;
    this.toggle.setAttribute('aria-pressed', String(next));
    this.toggle.querySelector('[data-reel-icon-pause]').hidden = !next;
    this.toggle.querySelector('[data-reel-icon-play]').hidden = next;
    this.toggle.querySelector('[data-reel-toggle-label]').textContent = next ? 'Pause the clip' : 'Play the clip';
  }

  /** "Play the active one, pause the rest" is one invariant, kept in one place. */
  sync() {
    this.videos.forEach((video, i) => {
      if (i === this.active && this.playing) {
        video.play()?.catch?.(() => undefined);
      } else {
        video.pause();
        if (i !== this.active && video.src) video.currentTime = 0;
      }
    });
  }

  setActive(index) {
    this.active = index;
    this.videos.forEach((video, i) => {
      const on = i === index;
      video.classList.toggle('opacity-100', on);
      video.classList.toggle('opacity-0', !on);
      video.classList.toggle('pointer-events-none', !on);
      if (on) video.removeAttribute('aria-hidden');
      else video.setAttribute('aria-hidden', 'true');
    });
    this.rows.forEach((row, i) => {
      const on = i === index;
      row.setAttribute('aria-current', String(on));
      row.classList.toggle('bg-paper/10', on);
      row.classList.toggle('bg-paper/5', !on);
      row.classList.toggle('[@media(hover:hover)_and_(pointer:fine)]:hover:bg-paper/[0.08]', !on);
      const num = row.querySelector('[data-reel-index]');
      num?.classList.toggle('text-blue', on);
      num?.classList.toggle('text-paper-45', !on);
      num?.classList.toggle('[@media(hover:hover)_and_(pointer:fine)]:group-hover:text-paper-70', !on);
      const title = row.querySelector('[data-reel-title]');
      title?.classList.toggle('text-paper', on);
      title?.classList.toggle('text-paper-70', !on);
    });
    if (this.live) this.live.textContent = this.rows[index]?.dataset.description || '';
    this.sync();
  }

  select(index) {
    if (index !== this.active) this.setActive(index);
    if (this.reduced.matches) return;
    this.load(index);
    this.setPlaying(true);
  }

  handleEnded(index) {
    if (index !== this.active) return;
    if (this.reduced.matches) {
      this.setPlaying(false);
      return;
    }
    const next = (index + 1) % this.videos.length;
    this.load(next);
    this.setActive(next);
  }

  handlePlaying(index) {
    if (index !== this.active || this.reduced.matches) return;
    this.load((index + 1) % this.videos.length);
  }

  hoverEnter(index) {
    if (!this.canHover.matches || index === this.active) return;
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
    this.hoverTimer = setTimeout(() => this.select(index), 120);
  }

  hoverLeave() {
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
    this.hoverTimer = null;
  }
}

if (!customElements.get('hs-reel')) customElements.define('hs-reel', HSReel);
