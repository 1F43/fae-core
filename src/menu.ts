/** Creates menus and manages keyboard focus among their items. */

import { verticalIndex } from './navigation.js';
import { attachScrollArea } from './scroll.js';

export function focusMenuItem(key: string, items: readonly HTMLButtonElement[]): boolean {
  const enabled = items.filter(item => !item.disabled);
  if (!enabled.length) return false;
  const current = enabled.findIndex(item => item.matches(':focus'));
  const index = verticalIndex(key, current, enabled.length);
  if (index === undefined) return false;
  const button = enabled[index];
  button.focus({ preventScroll: true });
  const viewport = button.closest<HTMLElement>('.ui-scroll-viewport');
  if (viewport && viewport.scrollHeight > viewport.clientHeight) {
    const item = button.getBoundingClientRect(), bounds = viewport.getBoundingClientRect();
    if (item.top < bounds.top) viewport.scrollTop += item.top - bounds.top;
    else if (item.bottom > bounds.bottom) viewport.scrollTop += item.bottom - bounds.bottom;
  }
  return true;
}

export type MenuItem =
  | { type: 'separator'; id: string }
  | { type: 'submenu'; id: string; label: string; items: readonly MenuItem[]; disabled?: boolean }
  | { type: 'heading'; id: string; label: string }
  | { type?: 'command'; id: string; label: string; run(): void; icon?: (doc: Document) => Element;
      checked?: boolean; disabled?: boolean; destructive?: boolean };

export interface MenuSurface {
  element: HTMLElement;
  open(items: readonly MenuItem[], label: string, x: number, y: number, alignRight?: boolean): boolean;
  dismiss(): void;
  dispose(): void;
}

export function createMenu(host: HTMLElement, options: {
  className?: string; group?: boolean; checkIcon?: (doc: Document) => Element;
} = {}): MenuSurface {
  const menu = host.ownerDocument.createElement('div');
  menu.className = options.className ?? 'ui-menu';
  menu.popover = 'auto';
  const entries = host.ownerDocument.createElement('div');
  entries.className = 'ui-menu-entries';
  menu.append(entries);
  let stopScroll: (() => void) | undefined;
  menu.setAttribute('role', options.group ? 'group' : 'menu');
  let submenu: MenuSurface | undefined;
  let opener: HTMLElement | null = null;
  function closeChild() {
    submenu?.dispose();
    submenu = undefined;
    menu.querySelector('[aria-expanded="true"]')?.setAttribute('aria-expanded', 'false');
  }

  menu.onpointerdown = (event) => event.stopPropagation();
  menu.onkeydown = (event) => {
    if (event.key === 'Escape' || event.key === 'ArrowLeft' && host.hasAttribute('popover')) {
      event.stopPropagation();
      event.preventDefault();
      dismiss();
      opener?.focus({ preventScroll: true });
    } else if (focusMenuItem(event.key, Array.from(entries.querySelectorAll<HTMLButtonElement>(':scope > button')))) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  function append(entry: MenuItem) {
    const doc = host.ownerDocument;
    if (entry.type === 'separator') {
      entries.append(doc.createElement('hr'));
      return;
    }
    if (entry.type === 'heading') {
      const heading = doc.createElement('strong');
      heading.textContent = entry.label;
      entries.append(heading);
      return;
    }
    const { label, disabled } = entry;
    const item = doc.createElement('button');
    item.type = 'button';
    item.dataset.command = entry.id;
    item.textContent = label;
    item.disabled = disabled === true;
    if (!options.group) item.setAttribute('role', 'menuitem');
    if (entry.type === 'submenu') {
      item.setAttribute('aria-haspopup', 'menu');
      item.setAttribute('aria-expanded', 'false');
      const openChild = () => {
        closeChild();
        submenu = createMenu(menu, options);
        const rect = item.getBoundingClientRect();
        if (submenu.open(entry.items, entry.label, rect.right, rect.top)) {
          item.setAttribute('aria-expanded', 'true');
          submenu.element.addEventListener('toggle', () => {
            if (!submenu?.element.matches(':popover-open')) item.setAttribute('aria-expanded', 'false');
          });
          const child = submenu.element;
          if (child.getBoundingClientRect().left < rect.right && rect.left >= child.offsetWidth) {
            child.style.left = (rect.left - child.offsetWidth) + 'px';
          }
        }
      };
      item.onclick = openChild;
      item.onkeydown = event => {
        if (event.key !== 'ArrowRight') return;
        event.stopPropagation();
        event.preventDefault();
        openChild();
      };
      entries.append(item);
      return;
    }
    const { run, icon, destructive, checked } = entry;
    if (checked !== undefined) {
      item.setAttribute('role', options.group ? 'checkbox' : 'menuitemcheckbox');
      item.setAttribute('aria-checked', String(checked));
      if (checked && options.checkIcon) item.prepend(options.checkIcon(doc));
    }
    if (icon) item.prepend(icon(doc));
    if (destructive) item.dataset.destructive = '';
    item.onclick = () => {
      let surface: HTMLElement | null = menu;
      while (surface?.matches(':popover-open')) {
        surface.hidePopover();
        surface = surface.parentElement?.closest('[popover]') ?? null;
      }
      run();
    };
    entries.append(item);
  }

  function open(items: readonly MenuItem[], label: string, x: number, y: number, alignRight = false) {
    closeChild();
    const active = host.getRootNode() as Document | ShadowRoot;
    opener = (active.activeElement ?? host.ownerDocument.activeElement) as HTMLElement | null;
    entries.replaceChildren();
    menu.setAttribute('aria-label', label);
    for (const item of items) append(item);
    if (!entries.childElementCount) return false;
    if (!menu.isConnected) host.append(menu);
    menu.showPopover();
    entries.scrollTop = 0;
    stopScroll ??= attachScrollArea(menu, entries, { observeContent: true });
    const viewport = host.ownerDocument.documentElement;
    const left = alignRight ? x - menu.offsetWidth : x;
    menu.style.left = Math.max(0, Math.min(left, viewport.clientWidth - menu.offsetWidth)) + 'px';
    menu.style.top = Math.max(0, Math.min(y, viewport.clientHeight - menu.offsetHeight)) + 'px';
    menu.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
    return true;
  }
  function dismiss() {
    closeChild();
    if (menu.matches(':popover-open')) menu.hidePopover();
  }
  return { element: menu, open, dismiss, dispose() { closeChild(); stopScroll?.(); menu.remove(); } };
}
