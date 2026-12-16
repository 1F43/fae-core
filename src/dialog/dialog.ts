/** Manages dialog focus, keyboard handling, and modal lifecycle. */

import { containsFocus, documentOrder, focusedElement, isHtmlElement, tabbable, visible } from './focus.js';
export { focusedElement } from './focus.js';

export interface DialogOptions {
  initialFocus?: HTMLElement | null;
  restoreFocus?: boolean | (() => boolean);
  closeOnEscape: boolean;
  onClose(): void;
}

interface DialogEntry {
  panel: HTMLElement;
  returnTarget: HTMLElement | null;
  lastFocused: HTMLElement | null;
  portals: Set<HTMLElement>;
  options: () => DialogOptions;
}

const dialogStack = Symbol('dialogStack');
type DialogDocument = Document & { [dialogStack]?: DialogFocusManager };
export function hasOpenDialogs(owner: Document | undefined = typeof document === 'undefined' ? undefined : document): boolean {
  return Boolean(owner && (owner as DialogDocument)[dialogStack]?.top());
}

function owns(entry: DialogEntry, node: Node | null): boolean {
  return containsFocus(entry.panel, node) || [...entry.portals].some(portal => portal.isConnected && containsFocus(portal, node));
}

function focusInside(entry: DialogEntry, initial = false): void {
  const preferred = initial ? entry.options().initialFocus : entry.lastFocused;
  const target = preferred && owns(entry, preferred) && visible(preferred) ? preferred : tabbable(entry.panel, entry.portals)[0] ?? entry.panel;
  target.focus({ preventScroll: true });
}

class DialogFocusManager {
  private entries: DialogEntry[] = [];
  private lastTop?: DialogEntry;

  constructor(private readonly document: Document) {}

  top(): DialogEntry | undefined {
    if (this.entries.length === 1) {
      const entry = this.entries[0];
      return entry.panel.isConnected ? entry : undefined;
    }
    let native: DialogEntry | undefined;
    for (let index = this.entries.length - 1; index >= 0; index--) {
      const entry = this.entries[index];
      if (entry.panel.matches('dialog:modal')) { native = entry; break; }
    }
    // Nested dialogs may register child-first.
    const ordered = this.entries.filter(entry => entry.panel.isConnected &&
      (!native || (!entry.panel.matches('dialog:modal') && containsFocus(native.panel, entry.panel))))
      .sort((left, right) => documentOrder(left.panel, right.panel));
    return ordered[ordered.length - 1] ?? native;
  }

  add(entry: DialogEntry): () => void {
    if (!this.entries.length) this.document.addEventListener('keydown', this.onKeyDown);
    this.entries.push(entry);
    this.lastTop = this.top();
    queueMicrotask(() => {
      if (this.top() !== entry || !entry.panel.isConnected) return;
      if (entry.options().initialFocus || !owns(entry, focusedElement(this.document))) focusInside(entry, true);
    });
    return () => {
      // An owner can remove its host before disposing the dialog.
      const wasTop = (entry.panel.isConnected ? this.top() : this.lastTop) === entry;
      this.entries = this.entries.filter(candidate => candidate !== entry);
      this.lastTop = this.top();
      if (!this.entries.length) {
        this.document.removeEventListener('keydown', this.onKeyDown);
        if ((this.document as DialogDocument)[dialogStack] === this) delete (this.document as DialogDocument)[dialogStack];
      }
      // Wait for removal/replacement to commit; never pull focus behind a new modal.
      queueMicrotask(() => {
        const restore = entry.options().restoreFocus ?? true;
        if (!wasTop || !(typeof restore === 'function' ? restore() : restore)) return;
        const next = (this.document as DialogDocument)[dialogStack]?.top();
        const target = entry.returnTarget?.ownerDocument === this.document ? entry.returnTarget : null;
        if (next) {
          if (target && owns(next, target) && visible(target)) target.focus({ preventScroll: true });
          else if (!owns(next, focusedElement(this.document))) focusInside(next);
        } else if (target && visible(target)) {
          target.focus({ preventScroll: true });
        }
      });
    };
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    const entry = this.top();
    if (!entry || event.defaultPrevented || event.isComposing) return;
    // Native modality also traverses slots and frames that querySelectorAll cannot see.
    if (entry.panel.matches('dialog:modal')) return;
    if (event.key === 'Escape') {
      // An owned non-modal popup gets first responsibility for its own Escape.
      const target = event.composedPath()[0] as Node;
      if (!containsFocus(entry.panel, target) && owns(entry, target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (entry.options().closeOnEscape) entry.options().onClose();
      return;
    }
    if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey) return;
    const stops = tabbable(entry.panel, entry.portals);
    const active = focusedElement(this.document);
    event.preventDefault();
    if (!stops.length) {
      entry.panel.focus({ preventScroll: true });
    } else {
      const index = stops.indexOf(active as HTMLElement);
      const next = index < 0 ? (event.shiftKey ? stops.length - 1 : 0)
        : (index + (event.shiftKey ? -1 : 1) + stops.length) % stops.length;
      stops[next].focus();
    }
  };
}

export function attachDialog(panel: HTMLElement, options: () => DialogOptions, opener = focusedElement(panel.ownerDocument)) {
  const owner = panel.ownerDocument;
  const win = owner.defaultView!;
  const manager = (owner as DialogDocument)[dialogStack] ??= new DialogFocusManager(owner);
  const entry: DialogEntry = {
    panel, returnTarget: isHtmlElement(opener) ? opener : null,
    lastFocused: null, portals: new Set(), options,
  };
  const remove = manager.add(entry);
  const observer = new win.MutationObserver(() => {
    for (const popup of entry.portals) if (!popup.isConnected) entry.portals.delete(popup);
    if (entry.lastFocused && !entry.lastFocused.isConnected) entry.lastFocused = null;
  });
  observer.observe(owner.body, { childList: true });
  function recordFocus(target: EventTarget | null) {
    if (manager.top() !== entry || !isHtmlElement(target)) return;
    if (!panel.contains(target)) {
      if (target.closest('[role="dialog"][aria-modal="true"]')) return;
      let root = target;
      while (root.parentElement && root.parentElement !== owner.body) root = root.parentElement;
      if (root.parentElement === owner.body) entry.portals.add(root);
    }
    if (owns(entry, target)) entry.lastFocused = target;
  }
  let disposed = false;
  const onFocus = (event: FocusEvent) => recordFocus(event.target);
  panel.addEventListener('focusin', onFocus);
  return {
    isTopmost: () => manager.top() === entry,
    recordFocus,
    dispose() {
      if (disposed) return;
      disposed = true;
      panel.removeEventListener('focusin', onFocus);
      observer.disconnect();
      remove();
    },
  };
}

export function openModal(shell: HTMLDialogElement, options: () => DialogOptions, opener = focusedElement(shell.ownerDocument)) {
  shell.removeAttribute('open');
  shell.showModal();
  const dialog = attachDialog(shell, options, opener);
  function cancel(event: Event) {
    event.preventDefault();
    if (options().closeOnEscape) options().onClose();
  }
  shell.addEventListener('cancel', cancel);
  return () => {
    shell.removeEventListener('cancel', cancel);
    dialog.dispose();
    shell.close();
    const restore = options().restoreFocus;
    if ((typeof restore === 'function' ? !restore() : restore === false) &&
        isHtmlElement(opener) && focusedElement(shell.ownerDocument) === opener) {
      opener.blur();
    }
  };
}
