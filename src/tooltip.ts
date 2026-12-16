/** Attaches a hover and keyboard tooltip and keeps its position within the viewport. */

import { createDomId } from './domId.js';
import { themePixels } from './theme.js';
import { attachOverlayScope, overlayHost } from './overlay.js';

const transientTooltipLayer = 'var(--ui-tooltip-z-index, calc(var(--z-app-popover, 2000001) + 1))';

function popupSize(popup: HTMLElement) {
  const { offsetWidth: width, offsetHeight: height } = popup;
  return width && height ? { width, height } : popup.getBoundingClientRect();
}

export function attachTooltip(anchor: HTMLElement, read: () => string | undefined, variant: 'hint' | 'validation' = 'hint') {
  const doc = anchor.ownerDocument,
    win = doc.defaultView!;
  let popup: HTMLElement | undefined, detach: (() => void) | undefined, timer: number | undefined;
  function close() {
    win.clearTimeout(timer);
    timer = undefined;
    if (!popup) return;
    const ids = (anchor.getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .filter((id) => id && id !== popup!.id);
    if (ids.length) anchor.setAttribute('aria-describedby', ids.join(' '));
    else anchor.removeAttribute('aria-describedby');
    detach?.();
    popup.remove();
    popup = undefined;
    win.removeEventListener('resize', position);
    win.removeEventListener('scroll', position, true);
  }
  function position() {
    if (!popup) return;
    const rect = anchor.getBoundingClientRect(),
      box = popupSize(popup);
    const style = win.getComputedStyle(popup);
    const inset = themePixels(style, '--tooltip-edge-gap', 4);
    const offset = themePixels(style, '--tooltip-offset', 5);
    const top = rect.top - box.height - offset;
    popup.dataset.side = top >= inset ? 'top' : 'bottom';
    popup.style.left =
      Math.max(inset, Math.min(win.innerWidth - box.width - inset, rect.left + (rect.width - box.width) / 2)) + 'px';
    popup.style.top =
      Math.max(inset, top >= inset ? top : Math.min(win.innerHeight - box.height - inset, rect.bottom + offset)) + 'px';
  }
  function open() {
    win.clearTimeout(timer);
    timer = undefined;
    const label = read();
    if (!label || !anchor.isConnected) return close();
    if (!popup) {
      popup = doc.createElement('div');
      popup.id = createDomId('ui-tooltip');
      popup.className = 'app-tooltip-content';
      popup.setAttribute('role', variant === 'validation' ? 'alert' : 'tooltip');
      popup.dataset.variant = variant;
      popup.style.position = 'fixed';
      popup.style.zIndex = transientTooltipLayer;
      popup.style.pointerEvents = 'none';
      overlayHost(anchor).append(popup);
      detach = attachOverlayScope(anchor, popup);
      anchor.setAttribute(
        'aria-describedby',
        [anchor.getAttribute('aria-describedby'), popup.id].filter(Boolean).join(' '),
      );
      win.addEventListener('resize', position);
      win.addEventListener('scroll', position, true);
    }
    popup.textContent = label;
    position();
  }
  function enter(event: MouseEvent | PointerEvent) {
    if (('pointerType' in event && event.pointerType === 'touch') || !read() || popup || timer !== undefined) return;
    timer = win.setTimeout(open, 200);
  }
  const events = new win.AbortController(),
    { signal } = events;
  anchor.addEventListener('pointermove', enter, { signal });
  anchor.addEventListener('pointerenter', enter, { signal });
  anchor.addEventListener('pointerleave', close, { signal });
  anchor.addEventListener('mouseover', enter, { signal });
  anchor.addEventListener('mouseout', event => {
    if (!(event.relatedTarget instanceof win.Node) || !anchor.contains(event.relatedTarget)) close();
  }, { signal });
  anchor.addEventListener('focus', open, { signal });
  anchor.addEventListener('blur', close, { signal });
  anchor.addEventListener('pointerdown', close, { signal });
  anchor.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') close();
    },
    { signal },
  );
  return {
    show: open,
    hide: close,
    update() {
      if (popup) open();
    },
    dispose() {
      events.abort();
      close();
    },
  };
}
