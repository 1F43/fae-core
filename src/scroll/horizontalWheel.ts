/** Maps wheel input to horizontal scrolling. */

import { motionMilliseconds, readMotionScale } from '../motion.js';
import { themePixels } from '../theme.js';

const defaultResponse = 42;
const defaultFirstFrame = 16;
const defaultLineHeight = 16;

interface HorizontalWheelOptions {
  contain?: boolean;
  smooth?: boolean;
}

export function bindHorizontalScroll(
  viewport: HTMLElement,
  frame: HTMLElement = viewport,
  { contain = false, smooth = false }: HorizontalWheelOptions = {},
) {
  const view = viewport.ownerDocument.defaultView!;
  let animation: number | undefined;
  let target = 0;
  let previousTime = 0;
  let response = defaultResponse;
  let firstFrame = defaultFirstFrame;

  function cancel() {
    if (animation !== undefined) view.cancelAnimationFrame(animation);
    animation = undefined;
    previousTime = 0;
  }

  function advance(time: number) {
    const position = viewport.scrollLeft;
    const remaining = target - position;
    const elapsed = previousTime ? time - previousTime : firstFrame;
    previousTime = time;
    const distance = Math.min(Math.abs(remaining), Math.max(1, Math.abs(remaining) * (1 - Math.exp(-elapsed / response))));
    viewport.scrollLeft = position + Math.sign(remaining) * distance;
    const current = viewport.scrollLeft;
    if (Math.abs(current - target) < 1 || current === position) {
      animation = undefined;
      previousTime = 0;
    } else animation = view.requestAnimationFrame(advance);
  }

  function wheel(event: WheelEvent) {
    if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey) return;
    const horizontal = Math.abs(event.deltaX) >= Math.abs(event.deltaY);
    if (horizontal && viewport.contains(event.target as Node)) {
      cancel();
      return;
    }
    const width = viewport.clientWidth;
    const range = viewport.scrollWidth - width;
    if (range <= 0) return;
    const style = view.getComputedStyle(viewport);
    if (!horizontal && viewport.scrollHeight > viewport.clientHeight + 1 && /auto|scroll/.test(style.overflowY)) return;
    const rtl = style.direction === 'rtl';
    const unit = event.deltaMode === 1
      ? Number.parseFloat(style.lineHeight) || themePixels(style, '--scroll-wheel-line-height', defaultLineHeight)
      : event.deltaMode === 2 ? width : 1;
    const delta = (horizontal ? event.deltaX : event.deltaY * (rtl ? -1 : 1)) * unit;
    if (!delta) return;
    const start = animation === undefined ? viewport.scrollLeft : target;
    const next = Math.min(rtl ? 0 : range, Math.max(rtl ? -range : 0, start + delta));
    if (contain || next !== start) event.preventDefault();
    if (next === start) return;
    const scale = smooth ? readMotionScale(viewport, style) : 0;
    response = scale ? motionMilliseconds(style.getPropertyValue('--scroll-wheel-response'), defaultResponse) * scale : 0;
    if (response > 0) {
      firstFrame = motionMilliseconds(style.getPropertyValue('--scroll-wheel-first-frame'), defaultFirstFrame);
      target = next;
      if (animation === undefined) animation = view.requestAnimationFrame(advance);
    } else {
      cancel();
      viewport.scrollLeft = next;
    }
  }

  frame.addEventListener('wheel', wheel, { passive: false });
  if (smooth) frame.addEventListener('click', cancel, true);
  return () => {
    frame.removeEventListener('wheel', wheel);
    if (smooth) frame.removeEventListener('click', cancel, true);
    cancel();
  };
}
