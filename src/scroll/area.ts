/** Attaches scroll areas and manages their draggable overlay thumbs. */

import { bindHorizontalScroll } from './horizontalWheel.js';

export function scrollThumbMetrics(span: number, total: number, track = span) {
  const size = Math.min(track, Math.max(28, (track * span) / (total || 1)));
  return { range: Math.max(0, total - span), size, travel: track - size };
}

export type ScrollAreaVisibility = 'auto' | 'always';

export interface ScrollAreaOptions {
  axis?: 'x' | 'y' | 'both';
  observeContent?: boolean;
  measureOnMount?: boolean;
  visibility?: ScrollAreaVisibility;
  alignTrackToViewport?: boolean;
}

export function attachScrollArea(frame: HTMLElement, viewport: HTMLElement, options: ScrollAreaOptions = {}): () => void {
  const doc = frame.ownerDocument;
  const win = doc.defaultView!;
  const events = new win.AbortController();
  const { signal } = events;
  const axes: readonly ('x' | 'y')[] = options.axis === 'x' ? ['x'] : options.axis === 'y' ? ['y'] : ['y', 'x'];
  const stopWheel = options.axis === 'y' ? undefined : bindHorizontalScroll(viewport, frame);
  const hadClass = viewport.classList.contains('ui-scroll-viewport');
  viewport.classList.add('ui-scroll-viewport');
  const previousVisibility = frame.getAttribute('data-scroll-visibility');
  if (options.visibility) frame.dataset.scrollVisibility = options.visibility;
  let timer: number | undefined;
  let deadline = 0;
  let hovered: HTMLElement | undefined;
  let drag: AbortController | undefined;
  let verticalThickness = 0;
  let horizontalThickness = 0;

  function activity(active: boolean) {
    if (frame.hasAttribute('data-scroll-active') === active) return;
    frame.toggleAttribute('data-scroll-active', active);
    for (const { el } of thumbs) el.dataset.active = String(active);
  }
  function hide() {
    const remaining = deadline - win.performance.now();
    if (remaining > 0) timer = win.setTimeout(hide, remaining);
    else {
      timer = undefined;
      activity(!!hovered || !!drag);
    }
  }
  function show() {
    activity(true);
    deadline = win.performance.now() + 700;
    if (timer === undefined) timer = win.setTimeout(hide, 700);
  }
  function thumb(axis: 'x' | 'y') {
    const vertical = axis === 'y';
    const el = frame.ownerDocument.createElement('span');
    el.className = 'ui-overlay-thumb';
    el.dataset.axis = axis;
    el.dataset.scrollThumb = vertical ? 'true' : 'horizontal';
    el.dataset.active = 'false';
    el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
    frame.append(el);
    let correction = 0;
    function measureThickness() {
      const thickness = parseFloat(win.getComputedStyle(el)[vertical ? 'width' : 'height']) || 0;
      if (vertical) verticalThickness = thickness;
      else horizontalThickness = thickness;
    }
    function snapEdge() {
      if (el.hidden) return;
      const bounds = el.getBoundingClientRect();
      const paintedSize = vertical ? bounds.width : bounds.height;
      const thickness = vertical ? verticalThickness : horizontalThickness;
      if (!paintedSize || !thickness) return;
      const scale = paintedSize / thickness;
      const density = win.devicePixelRatio || 1;
      const edge = (vertical ? bounds.right : bounds.bottom) - correction * scale;
      correction = (Math.round(edge * density) / density - edge) / scale;
      if (vertical) {
        el.style.marginLeft = `${correction}px`;
        el.style.marginRight = `${-correction}px`;
      } else el.style.marginBottom = `${-correction}px`;
    }
    let lastSize: number | undefined, lastOffset: number | undefined;
    function update({ range, size, travel }: ReturnType<typeof scrollThumbMetrics>, position: number) {
      const hidden = range <= 0 || travel <= 0;
      if (el.hidden !== hidden) el.hidden = hidden;
      if (hidden) return;
      const offset = position * travel / range;
      if (size !== lastSize) {
        el.style[vertical ? 'height' : 'width'] = size + 'px';
        lastSize = size;
      }
      if (offset !== lastOffset) {
        el.style.transform = vertical ? 'translateY(' + offset + 'px)' : 'translateX(' + offset + 'px)';
        lastOffset = offset;
      }
    }
    el.addEventListener('pointerenter', () => { hovered = el; show(); }, { signal });
    el.addEventListener('pointerleave', () => { if (hovered === el) hovered = undefined; show(); }, { signal });
    el.addEventListener('pointerdown', event => {
      if (event.button !== 0 || drag) return;
      const { range, travel } = metrics()[axis];
      if (!travel || !range) return;
      event.preventDefault();
      event.stopPropagation();
      const dragWindow = el.ownerDocument.defaultView!;
      const operation = drag = new dragWindow.AbortController();
      const listener = { signal: operation.signal };
      const start = vertical ? event.clientY : event.clientX;
      const initial = vertical ? viewport.scrollTop : viewport.scrollLeft;
      el.dataset.dragging = '';
      show();
      const finish = (end: Event) => {
        if ('pointerId' in end && end.pointerId !== event.pointerId) return;
        operation.abort();
        drag = undefined;
        delete el.dataset.dragging;
        show();
      };
      dragWindow.addEventListener('pointermove', move => {
        if (move.pointerId !== event.pointerId) return;
        const value = initial + ((vertical ? move.clientY : move.clientX) - start) * range / travel;
        if (vertical) viewport.scrollTop = value;
        else viewport.scrollLeft = value;
      }, listener);
      dragWindow.addEventListener('pointerup', finish, listener);
      dragWindow.addEventListener('pointercancel', finish, listener);
      dragWindow.addEventListener('blur', finish, listener);
      if (typeof el.setPointerCapture === 'function' && event.isPrimary) {
        el.setPointerCapture(event.pointerId);
        el.addEventListener('lostpointercapture', finish, listener);
      }
    }, { signal });
    return { axis, el, measureThickness, snapEdge, update };
  }
  const thumbs = axes.map(thumb);
  function metrics() {
    const { clientWidth, scrollWidth, clientHeight, scrollHeight } = viewport;
    const cornerClearance = 1 / (win.devicePixelRatio || 1);
    const horizontalTrack = clientWidth - verticalThickness - cornerClearance;
    const verticalTrack = clientHeight - horizontalThickness - cornerClearance;
    const both = axes.length === 2 && horizontalThickness > 0 && verticalThickness > 0
      && scrollWidth > clientWidth && scrollHeight > clientHeight
      && horizontalTrack > 28 && verticalTrack > 28;
    return {
      x: scrollThumbMetrics(clientWidth, scrollWidth, both ? horizontalTrack : clientWidth),
      y: scrollThumbMetrics(clientHeight, scrollHeight, both ? verticalTrack : clientHeight),
    };
  }
  function update() {
    const sizes = metrics();
    const top = axes.includes('y') ? viewport.scrollTop : 0;
    const left = axes.includes('x') ? viewport.scrollLeft : 0;
    for (const item of thumbs) item.update(sizes[item.axis], item.axis === 'y' ? top : left);
  }
  function measure() {
    if (options.alignTrackToViewport) {
      for (const { axis, el } of thumbs) {
        if (axis === 'x') el.style.left = viewport.offsetLeft + 'px';
        else el.style.top = viewport.offsetTop + 'px';
      }
    }
    for (const item of thumbs) item.measureThickness();
    update();
    for (const item of thumbs) item.snapEdge();
  }
  function sync() { update(); show(); }
  const scrollTarget = viewport === doc.scrollingElement ? doc : viewport;
  scrollTarget.addEventListener('scroll', sync, { passive: true, signal });
  const observer = win.ResizeObserver ? new win.ResizeObserver(measure) : undefined;
  if (observer) {
    observer.observe(viewport);
    for (const { el } of thumbs) observer.observe(el);
  } else win.addEventListener('resize', measure, { signal });
  const children = new Set<Element>();
  function syncChildren() {
    for (const child of children) if (child.parentElement !== viewport) {
      observer?.unobserve(child);
      children.delete(child);
    }
    for (const child of viewport.children) if (!children.has(child)) {
      children.add(child);
      observer?.observe(child);
    }
  }
  const mutations = options.observeContent ? new win.MutationObserver(() => { syncChildren(); if (!observer) measure(); }) : undefined;
  if (mutations) {
    syncChildren();
    mutations.observe(viewport, { childList: true });
  }
  if (options.measureOnMount !== false) measure();
  return () => {
    events.abort();
    drag?.abort();
    stopWheel?.();
    win.clearTimeout(timer);
    observer?.disconnect();
    mutations?.disconnect();
    thumbs.forEach(item => item.el.remove());
    delete frame.dataset.scrollActive;
    if (options.visibility) {
      if (previousVisibility === null) delete frame.dataset.scrollVisibility;
      else frame.dataset.scrollVisibility = previousVisibility;
    }
    if (!hadClass) viewport.classList.remove('ui-scroll-viewport');
  };
}

export type ScrollOptions = ScrollAreaOptions;

export function attachDocumentScrollArea(doc: Document): () => void {
  const viewport = doc.scrollingElement as HTMLElement | null;
  if (!viewport || !doc.body) return () => {};
  const frame = doc.createElement('div');
  frame.className = 'ui-document-scroll-frame';
  doc.body.append(frame);
  const detach = attachScrollArea(frame, viewport, { axis: 'y', observeContent: true });
  return () => {
    detach();
    frame.remove();
  };
}

