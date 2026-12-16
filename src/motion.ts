/** Provides motion preferences, timing, and animation helpers. */

const motionQueries = new WeakMap<Window, { matchMedia: Window['matchMedia']; query: MediaQueryList }>();

export function prefersReducedMotion(view: Window | null | undefined = globalThis.window): boolean {
  if (!view?.matchMedia) return false;
  const cached = motionQueries.get(view);
  if (cached?.matchMedia === view.matchMedia) return cached.query.matches;
  const query = view.matchMedia('(prefers-reduced-motion: reduce)');
  motionQueries.set(view, { matchMedia: view.matchMedia, query });
  return query.matches;
}

export function readMotionScale(element: HTMLElement, styles?: CSSStyleDeclaration) {
  const view = element.ownerDocument.defaultView;
  if (prefersReducedMotion(view)) return 0;
  const enabled = element.closest?.('[animation-enabled]')?.getAttribute('animation-enabled');
  if (enabled === 'false') return 0;
  const computed = styles ?? view?.getComputedStyle?.(element);
  if (computed?.getPropertyValue?.('--animation-enabled')?.trim() === '0') return 0;
  const scale = Number.parseFloat(computed?.getPropertyValue?.('--motion-scale') ?? '');
  return Number.isFinite(scale) ? Math.max(0, scale) : 1;
}

export function motionMilliseconds(time: string, fallback: number) {
  const value = Number.parseFloat(time);
  return Number.isFinite(value) ? Math.max(0, value) * (time.trim().endsWith('ms') ? 1 : 1000) : fallback;
}

export function readSlideTiming(element: HTMLElement, durationProperty = '--motion-slide') {
  const styles = element.ownerDocument.defaultView?.getComputedStyle(element);
  const scale = readMotionScale(element, styles);
  const time = styles?.getPropertyValue(durationProperty).trim() ?? '';
  const duration = motionMilliseconds(time, 240 * scale);
  return {
    duration: scale ? duration : 0,
    easing: styles?.getPropertyValue('--motion-easing').trim() || 'ease-out',
  };
}

export function panelOffsets(root: HTMLElement, vertical: boolean, forward: boolean, distance?: number) {
  const rtl = !vertical && root.ownerDocument.defaultView?.getComputedStyle(root).direction === 'rtl';
  const sign = forward !== rtl ? 1 : -1;
  function offset(direction: number) {
    const shift = distance === undefined ? 'calc(' + direction + ' * var(--ui-control-height))' : direction * distance + 'px';
    return vertical ? '0 ' + shift : shift + ' 0';
  }
  return { start: offset(sign), end: offset(-sign) };
}

export function slidePanelPair(
  previous: HTMLElement, next: HTMLElement, root: HTMLElement, viewport: HTMLElement,
  vertical: boolean, forward: boolean, timing: ReturnType<typeof readSlideTiming>,
) {
  const distance = vertical ? viewport.clientHeight : viewport.clientWidth;
  const { start, end } = panelOffsets(root, vertical, forward, distance);
  const options = { ...timing, fill: 'both' } as const;
  const exit = previous.animate([{ translate: '0 0' }, { translate: end }], options);
  const entrance = next.animate([{ translate: start }, { translate: '0 0' }], options);
  return { entrance, exit };
}

const highlight = Symbol('highlight');
type HighlightedElement = HTMLElement & { [highlight]?: () => void };

/** Hold a static emphasis while letting the component stylesheet choose its appearance. */
export function holdHighlight(element: HTMLElement, duration: number): () => void {
  const target: HighlightedElement = element;
  target[highlight]?.();
  const view = element.ownerDocument.defaultView ?? globalThis.window;
  element.dataset.uiHighlight = '';
  const timeout = view.setTimeout(clear, duration);
  function clear() {
    if (target[highlight] !== clear) return;
    view.clearTimeout(timeout);
    view.removeEventListener('pagehide', clear);
    delete element.dataset.uiHighlight;
    delete target[highlight];
  }
  target[highlight] = clear;
  view.addEventListener('pagehide', clear, { once: true });
  return clear;
}
