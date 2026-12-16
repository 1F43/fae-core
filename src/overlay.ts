/** Positions overlays and manages their containment and scope. */

export interface DropdownPosition {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

export interface DropdownPositionOptions {
  viewport?: Pick<Window, 'innerWidth' | 'innerHeight'> | null;
  topOffset?: number;
  horizontalGap?: number;
  minWidth?: number;
  estimatedHeight?: number;
}

export function getViewportClampedDropdownPosition(
  anchorRect: DOMRect,
  preferredWidth: number,
  options: DropdownPositionOptions = {}
): DropdownPosition {
  const topOffset = options.topOffset ?? 2;
  const horizontalGap = options.horizontalGap ?? 8;
  const minWidth = options.minWidth ?? preferredWidth;
  const estimatedHeight = options.estimatedHeight ?? 320;
  const viewport = options.viewport ?? (typeof window === 'undefined' ? null : window);
  const viewportWidth = viewport?.innerWidth ?? preferredWidth + horizontalGap * 2;
  const viewportHeight = viewport?.innerHeight ?? estimatedHeight + topOffset * 2;
  const availableWidth = Math.max(0, viewportWidth - horizontalGap * 2);
  const width = Math.min(Math.max(preferredWidth, minWidth), availableWidth || preferredWidth);
  const maxLeft = Math.max(horizontalGap, viewportWidth - width - horizontalGap);
  const left = Math.max(horizontalGap, Math.min(anchorRect.left, maxLeft));
  const spaceBelow = Math.max(0, viewportHeight - anchorRect.bottom - topOffset - horizontalGap);
  const spaceAbove = Math.max(0, anchorRect.top - topOffset - horizontalGap);
  const openAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
  const maxHeight = Math.min(Math.max(0, viewportHeight - horizontalGap * 2), openAbove ? spaceAbove : spaceBelow);
  const height = Math.min(estimatedHeight, maxHeight);
  const top = openAbove ? anchorRect.top - height - topOffset : anchorRect.bottom + topOffset;

  return {
    top: Math.max(horizontalGap, Math.min(top, viewportHeight - horizontalGap - height)),
    left,
    width,
    maxHeight,
  };
}

export function overlayHost(anchor: HTMLElement): HTMLElement {
  let projectedContent: HTMLElement | null = null;
  for (let node: Element | null = anchor; node;) {
    if (node.matches('dialog:modal')) return projectedContent ?? node as HTMLElement;
    if (node.assignedSlot) {
      projectedContent ??= node as HTMLElement;
      node = node.assignedSlot;
    } else {
      const root = node.getRootNode();
      node = node.parentElement ?? ('host' in root ? (root as ShadowRoot).host : null);
    }
  }
  return anchor.ownerDocument.body;
}

const overlayOwner = Symbol('overlayOwner');
type OwnedPortal = HTMLElement & { [overlayOwner]?: { anchor: HTMLElement } };

export function containsOverlay(container: HTMLElement, target: Node): boolean {
  let node: Node | null = target;
  const visited = new Set<Node>();
  while (node && !visited.has(node)) {
    visited.add(node);
    if (container.contains(node)) return true;
    node = (node as OwnedPortal)[overlayOwner]?.anchor ?? node.parentNode;
  }
  return false;
}

export function attachOverlayScope(anchor: HTMLElement, portal: HTMLElement) {
  const owned: OwnedPortal = portal;
  const scope = { anchor };
  owned[overlayOwner] = scope;
  function release() {
    if (owned[overlayOwner] === scope) delete owned[overlayOwner];
  }
  if (portal.parentElement === anchor) return release;
  let copied = new Set<string>();
  const sync = () => {
    if (owned[overlayOwner] !== scope) return;
    const computed = anchor.ownerDocument.defaultView?.getComputedStyle(anchor);
    if (!computed) return;
    const next = new Set<string>();
    for (let index = 0, count = computed.length; index < count; index++) {
      const name = computed[index];
      if (!name.startsWith('--')) continue;
      next.add(name);
      const value = computed.getPropertyValue(name);
      if (portal.style.getPropertyValue(name) !== value) portal.style.setProperty(name, value);
    }
    copied.forEach(name => { if (!next.has(name)) portal.style.removeProperty(name); });
    copied = next;
  };
  sync();
  const observer = new anchor.ownerDocument.defaultView!.MutationObserver(sync);
  for (let node: HTMLElement | null = anchor; node; node = node.parentElement) {
    observer.observe(node, { attributes: true, attributeFilter: ['class', 'style', 'animation-enabled'] });
  }
  return () => { observer.disconnect(); release(); };
}
