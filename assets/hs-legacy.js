/**
 * Behaviour for the restyled legacy content sections.
 *
 *   <hs-review-feed>  review-module "feed" filter chips. Filters by hiding rows
 *                     rather than re-fetching — every review is already in the
 *                     document. Without this script every review is visible
 *                     and the chips do nothing, which is the right way round
 *                     for a failure. The pressed chip is `aria-pressed="true"`,
 *                     which the markup styles via aria-pressed: utilities.
 */
(() => {
  class HSReviewFeed extends HTMLElement {
    connectedCallback() {
      this.list = this.querySelector('[data-review-list]');
      this.empty = this.querySelector('[data-review-empty]');
      this.chips = [...this.querySelectorAll('[data-review-filter]')];
      if (!this.list || !this.chips.length) return;
      this.items = [...this.list.children];
      this.chips.forEach((chip) =>
        chip.addEventListener('click', () => this.apply(chip.dataset.reviewFilter, chip)),
      );
    }

    apply(filter, chip) {
      this.chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      const [kind, value] = filter.split(':');
      let shown = 0;
      this.items.forEach((item) => {
        let match = true;
        if (kind === 'rating') match = item.dataset.rating === value;
        else if (kind === 'tag') match = item.dataset.tag === value;
        item.hidden = !match;
        if (match) shown += 1;
      });
      if (this.empty) this.empty.hidden = shown > 0;
    }
  }

  if (!customElements.get('hs-review-feed')) customElements.define('hs-review-feed', HSReviewFeed);
})();
