/** Manages pointer and keyboard resizing, including cancellation and committed ratios. */

// A document has one body cursor/selection state. Concurrent resize gestures
// cannot independently own and restore it (for example, a second touch).
const activeResize = 'data-ui-splitter-active';

export interface SplitterProps {
  direction: 'vertical' | 'horizontal';
  ratio?: number;
  getContainerSize: () => number;
  onRatioChange?: (ratio: number) => void;
  onRatioPreview?: (ratio: number) => void;
  onRatioCommit?: (ratio: number) => void;
  minRatio?: number;
  maxRatio?: number;
  onPixelDelta?: (pixels: number) => void;
  onDragStart?: (element: HTMLElement) => void;
  onDragEnd?: () => void;
  snapRatio?: (ratio: number) => number;
  onLayoutSizeChanged?: () => void;
  notifyLayoutOnDrag?: boolean;
  thickness?: number;
  margin?: number;
  grip?: 'segment' | 'aligned';
  label?: string;
  className?: string;
  dockBoundary?: boolean;
}

export function splitterInteraction(setActive: (active: boolean) => void) {
  let release: ((unmount?: boolean) => void) | undefined;
  let rollback: (() => void) | undefined;
  function start(
    event: Pick<
      PointerEvent,
      'button' | 'pointerId' | 'clientX' | 'clientY' | 'preventDefault' | 'stopPropagation'
    >,
    target: HTMLElement,
    props: SplitterProps,
  ) {
    const {
      direction,
      ratio = 0.5,
      minRatio = 0.05,
      maxRatio = 0.95,
      getContainerSize,
      onRatioChange,
      onRatioPreview,
      onRatioCommit,
      onPixelDelta,
      onDragStart,
      onDragEnd,
      onLayoutSizeChanged,
      notifyLayoutOnDrag = true,
      snapRatio,
    } = props;
    const vertical = direction === 'vertical';
    const clamp = (value: number) => Math.max(minRatio, Math.min(maxRatio, value));
    if (event.button !== 0) return;
    if (maxRatio - minRatio < 1e-9) return;
    const doc = target.ownerDocument;
    const body = doc.body;
    if (body.hasAttribute(activeResize)) return;
    event.preventDefault();
    event.stopPropagation();
    const view = doc.defaultView!;
    const pointerId = event.pointerId;
    const cursor = body.style.cursor,
      userSelect = body.style.userSelect;
    const start = vertical ? event.clientX : event.clientY;
    const size = Math.max(1, getContainerSize());
    let latest = ratio,
      published = ratio,
      last = start,
      pixels = 0,
      raf: number | null = null,
      finished = false;
    const publish = onRatioPreview ?? onRatioChange;
    const needsPublish = () => (onPixelDelta ? pixels !== 0 : !!publish && latest !== published);
    const notify = () => {
      if (notifyLayoutOnDrag) onLayoutSizeChanged?.();
    };
    const flush = () => {
      if (raf !== null) view.cancelAnimationFrame(raf);
      raf = null;
      if (finished || !needsPublish()) return;
      try {
        if (onPixelDelta) {
          const delta = pixels;
          pixels = 0;
          onPixelDelta(delta);
        } else {
          published = latest;
          publish?.(latest);
        }
        notify();
      } catch (error) {
        cleanup();
        throw error;
      }
    };
    const cleanup = (unmount = false) => {
      if (finished) return;
      finished = true;
      if (raf !== null) view.cancelAnimationFrame(raf);
      raf = null;
      pixels = 0;
      doc.removeEventListener('pointermove', move);
      doc.removeEventListener('pointerup', up);
      doc.removeEventListener('pointercancel', cancelPointer);
      target.removeEventListener('lostpointercapture', cancelPointer);
      doc.removeEventListener('keydown', key);
      view.removeEventListener('blur', cancel);
      try {
        target.releasePointerCapture(pointerId);
      } catch {
        /* optional */
      }
      body.style.cursor = cursor;
      body.style.userSelect = userSelect;
      body.removeAttribute(activeResize);
      release = undefined;
      rollback = undefined;
      if (!unmount) setActive(false);
      onDragEnd?.();
    };
    const sample = (e: PointerEvent) => {
      const position = vertical ? e.clientX : e.clientY;
      const next = clamp(ratio + (position - start) / size);
      latest = e.altKey ? next : clamp(snapRatio?.(next) ?? next);
      pixels += position - last;
      last = position;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId || finished) return;
      sample(e);
      if (raf === null && needsPublish()) raf = view.requestAnimationFrame(flush);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId || finished) return;
      // Apply the final sample synchronously. No preview can fire after commit.
      try {
        sample(e);
        flush();
        if (latest !== ratio) {
          (onRatioCommit ?? (onRatioPreview ? onRatioChange : undefined))?.(latest);
          if (!publish && !onPixelDelta) notify();
        }
      } finally {
        cleanup();
      }
    };
    const cancel = () => {
      if (finished) return;
      try {
        if (!onPixelDelta && published !== ratio) {
          publish?.(ratio);
          notify();
        }
      } finally {
        cleanup();
      }
    };
    const cancelPointer = (e: PointerEvent) => {
      if (e.pointerId === pointerId) cancel();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    };
    release = cleanup;
    rollback = cancel;
    body.setAttribute(activeResize, '');
    try {
      target.setPointerCapture(pointerId);
    } catch {
      /* jsdom / unsupported browser */
    }
    setActive(true);
    body.style.cursor = vertical ? 'ew-resize' : 'ns-resize';
    body.style.userSelect = 'none';
    doc.addEventListener('pointermove', move);
    doc.addEventListener('pointerup', up);
    doc.addEventListener('pointercancel', cancelPointer);
    target.addEventListener('lostpointercapture', cancelPointer);
    doc.addEventListener('keydown', key);
    view.addEventListener('blur', cancel);
    try {
      onDragStart?.(target);
    } catch (error) {
      cleanup();
      throw error;
    }
  }

  function key(
    e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'preventDefault'>,
    target: HTMLElement,
    props: SplitterProps,
  ) {
    const {
      direction,
      ratio = 0.5,
      minRatio = 0.05,
      maxRatio = 0.95,
      onPixelDelta,
      getContainerSize,
      onRatioPreview,
      onRatioCommit,
      onRatioChange,
      onLayoutSizeChanged,
    } = props;
    const vertical = direction === 'vertical';
    const clamp = (value: number) => Math.max(minRatio, Math.min(maxRatio, value));
    const negative = vertical ? 'ArrowLeft' : 'ArrowUp',
      positive = vertical ? 'ArrowRight' : 'ArrowDown';
    if (![negative, positive, 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    if (maxRatio - minRatio < 1e-9 || target.ownerDocument.body.hasAttribute(activeResize)) return;
    const step = e.shiftKey ? 0.1 : 0.02;
    const next = clamp(
      e.key === 'Home' ? minRatio : e.key === 'End' ? maxRatio : ratio + (e.key === negative ? -step : step),
    );
    if (next === ratio) return;
    if (onPixelDelta) {
      const delta = (next - ratio) * getContainerSize();
      props.onDragStart?.(target);
      try {
        onPixelDelta(delta);
      } finally {
        props.onDragEnd?.();
      }
    }
    else {
      onRatioPreview?.(next);
      (onRatioCommit ?? onRatioChange)?.(next);
    }
    onLayoutSizeChanged?.();
  }
  return { start, key, cancel: () => rollback?.(), dispose: () => release?.(true) };
}
