/** Finds and orders focusable elements for dialog focus management. */

const focusableSelector = 'a[href], area[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"], audio[controls], video[controls], iframe';

export function isHtmlElement(target: EventTarget | null): target is HTMLElement {
  return (target as Element | null)?.namespaceURI === 'http://www.w3.org/1999/xhtml';
}

export function focusedElement(doc: Document) {
  let active = doc.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

function isRadio(element: HTMLElement): element is HTMLInputElement {
  return element.localName === 'input' && (element as HTMLInputElement).type === 'radio';
}

export function visible(element: HTMLElement): boolean {
  if (!element.isConnected || element.closest('[hidden], [inert], [aria-hidden="true"]')
    || element.matches(':disabled, input[type="hidden"]') || !element.getClientRects().length) return false;
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  return style?.display !== 'none' && style?.visibility !== 'hidden' && style?.visibility !== 'collapse';
}

export function documentOrder(left: HTMLElement, right: HTMLElement): number {
  if (left === right) return 0;
  return left.compareDocumentPosition(right) & right.ownerDocument.defaultView!.Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

export function containsFocus(root: HTMLElement, node: Node | null): boolean {
  if (root.contains(node)) return true;
  while (node) {
    if (node === root) return true;
    node = (node as Element).assignedSlot ?? node.parentNode ?? (node as ShadowRoot).host;
  }
  return false;
}

export function tabbable(panel: HTMLElement, portals: ReadonlySet<HTMLElement>): HTMLElement[] {
  const roots = [panel, ...portals].filter(root => root.isConnected);
  const candidates = [...new Set(roots.flatMap(root => [
    ...(root.matches(focusableSelector) ? [root] : []), ...root.querySelectorAll<HTMLElement>(focusableSelector),
  ]))]
    .filter(element => element.tabIndex >= 0 && visible(element));
  // Native radio groups contribute one stop to sequential keyboard navigation.
  return candidates.filter(element => {
    if (!isRadio(element) || !element.name) return true;
    const group = candidates.filter((candidate): candidate is HTMLInputElement => isRadio(candidate)
      && candidate.name === element.name && candidate.form === element.form);
    return (group.find(candidate => candidate.checked) ?? group[0]) === element;
  }).sort((left, right) => {
    const leftOrder = left.tabIndex > 0 ? left.tabIndex : Number.MAX_SAFE_INTEGER;
    const rightOrder = right.tabIndex > 0 ? right.tabIndex : Number.MAX_SAFE_INTEGER;
    return leftOrder - rightOrder || documentOrder(left, right);
  });
}
