/** Provides horizontal scroll controls and edge detection. */

import { readMotionScale } from '../motion.js';

export function horizontalScrollEdges(viewport: HTMLElement, frame: HTMLElement) {
  const max = viewport.scrollWidth - viewport.clientWidth;
  if (max <= 1 || viewport.scrollWidth <= frame.clientWidth + 1)
    return { canScrollLeft: false, canScrollRight: false };
  const rtl = viewport.ownerDocument.defaultView!.getComputedStyle(viewport).direction === 'rtl';
  const left = viewport.scrollLeft + (rtl ? max : 0);
  return { canScrollLeft: left > 1, canScrollRight: max - left > 1 };
}

const arrowButtonClass = 'ui-horizontal-overflow-scroller__button';
export const horizontalScrollArrows = {
  left: { glyph: '‹', className: arrowButtonClass + ' ' + arrowButtonClass + '--start', sign: -1 },
  right: { glyph: '›', className: arrowButtonClass + ' ' + arrowButtonClass + '--end', sign: 1 },
} as const;

export function scrollHorizontalBy(viewport: HTMLElement, distance: number, behavior: ScrollBehavior = 'smooth') {
  viewport.scrollBy({ left: distance, behavior: readMotionScale(viewport) ? behavior : 'instant' });
}

export function createHorizontalScrollArrow(viewport: HTMLElement, side: keyof typeof horizontalScrollArrows, step = 120) {
  const arrow = horizontalScrollArrows[side];
  const button = viewport.ownerDocument.createElement('button');
  button.type = 'button';
  button.className = arrow.className;
  button.textContent = arrow.glyph;
  button.onclick = () => scrollHorizontalBy(viewport, arrow.sign * step);
  return button;
}

