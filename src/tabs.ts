/** Creates tab strips and manages selection, navigation, and renaming. */

import { navigationIndex, navigationKey } from './navigation.js';

export interface TabStripOptions {
  ids: readonly string[];
  selected: string;
  title(id: string): string;
  onSelect(id: string): void;
  onNavigate?(id: string): void;
  onRename?(id: string, title: string): void;
  renameLabel?: string;
  configureTab?(tab: HTMLButtonElement, id: string): void;
  disabled?(id: string): boolean;
}

export function nextTabIndex(key: string, index: number, count: number): number | undefined {
  return navigationIndex(key, index, count);
}

export function attachInlineRename(input: HTMLInputElement, finish: (name: string | null) => void) {
  let editing = true;
  function end(save: boolean) {
    if (!editing) return;
    editing = false;
    finish(save ? input.value.trim() || null : null);
  }
  function blur() { end(true); }
  function keydown(event: KeyboardEvent) {
    if (event.isComposing || event.keyCode === 229 || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    event.stopPropagation();
    end(event.key === 'Enter');
  }
  input.addEventListener('blur', blur);
  input.addEventListener('keydown', keydown);
  input.focus();
  input.select();
  return () => {
    editing = false;
    input.removeEventListener('blur', blur);
    input.removeEventListener('keydown', keydown);
  };
}

export function createTabStrip(host: HTMLElement, options: TabStripOptions) {
  const doc = host.ownerDocument;
  const tabs = new Map<string, HTMLButtonElement>();
  let selected: HTMLButtonElement | undefined;
  let finishEdit: ((save: boolean) => void) | undefined;
  host.setAttribute('role', 'tablist');

  function setSelected(id: string) {
    const next = tabs.get(id);
    if (next === selected) return;
    if (selected) {
      selected.tabIndex = -1;
      selected.setAttribute('aria-selected', 'false');
    }
    if (next) {
      next.tabIndex = 0;
      next.setAttribute('aria-selected', 'true');
    }
    selected = next;
  }

  function rename(id: string) {
    const tab = tabs.get(id);
    if (!tab?.isConnected || tab.disabled || !options.onRename) return;
    finishEdit?.(true);
    const input = doc.createElement('input');
    input.className = 'ui-tab-name';
    input.setAttribute('aria-label', options.renameLabel ?? 'Tab name');
    input.value = options.title(id);
    tab.replaceWith(input);
    let detach: (() => void) | undefined;
    const finish = (save: boolean) => {
      if (finishEdit !== finish) return;
      finishEdit = undefined;
      detach?.();
      input.replaceWith(tab);
      tab.focus();
      const name = input.value.trim();
      if (save && name) options.onRename?.(id, name);
    };
    finishEdit = finish;
    detach = attachInlineRename(input, name => finish(name !== null));
  }

  for (const id of options.ids) {
    const tab = doc.createElement('button');
    tab.type = 'button';
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-label', options.title(id));
    tab.textContent = options.title(id);
    tab.disabled = options.disabled?.(id) ?? false;
    options.configureTab?.(tab, id);
    tab.tabIndex = -1;
    tab.setAttribute('aria-selected', 'false');
    tabs.set(id, tab);
    tab.onclick = () => options.onSelect(id);
    if (options.onRename) tab.ondblclick = () => rename(id);
    tab.onkeydown = event => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'F2' && options.onRename) {
        event.preventDefault();
        rename(id);
        return;
      }
      const enabled = options.ids.filter(key => {
        const button = tabs.get(key);
        return button && !button.hidden && !button.disabled && !options.disabled?.(key);
      });
      const rtl = doc.defaultView?.getComputedStyle(host).direction === 'rtl';
      const next = navigationIndex(navigationKey(event.key, false, rtl), enabled.indexOf(id), enabled.length);
      if (next === undefined) return;
      event.preventDefault();
      const target = enabled[next];
      if (options.onNavigate) options.onNavigate(target);
      else tabs.get(target)?.focus();
    };
  }
  host.replaceChildren(...tabs.values());
  setSelected(options.selected);
  return {
    rename,
    setSelected,
    dispose() {
      finishEdit?.(false);
      for (const tab of tabs.values()) tab.remove();
      tabs.clear();
      selected = undefined;
    },
  };
}

export function bindSelectionIndicator(group: HTMLElement) {
  let selected: HTMLElement | undefined;

  function position() {
    if (!selected?.offsetWidth) {
      delete group.dataset.indicator;
      return;
    }
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = selected;
    group.dataset.indicator = '';
    group.style.setProperty('--selection-indicator-x', `${offsetLeft}px`);
    group.style.setProperty('--selection-indicator-y', `${offsetTop}px`);
    group.style.setProperty('--selection-indicator-width', `${offsetWidth}px`);
    group.style.setProperty('--selection-indicator-height', `${offsetHeight}px`);
  }

  const Observer = group.ownerDocument.defaultView?.ResizeObserver;
  const observer = Observer && new Observer(position);
  observer?.observe(group);
  return {
    update(next: HTMLElement | undefined) {
      if (selected !== next) {
        if (selected) observer?.unobserve(selected);
        group.toggleAttribute('data-slide-indicator', Boolean(selected && next));
        selected = next;
        if (selected) observer?.observe(selected);
      }
      position();
    },
    dispose() { observer?.disconnect(); },
  };
}
