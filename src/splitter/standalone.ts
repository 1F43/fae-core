/** Mounts a standalone splitter with localized accessible labels, update, and teardown. */

import { splitterElement } from './handle.js';
import type { SplitterProps } from './interaction.js';
import { standaloneStyle } from './presentation.js';
import { createLocaleResolver } from '../locale.js';

const labels = {
  en: 'Resize panels',
  fr: 'Redimensionner les panneaux',
  es: 'Cambiar el tamaño de los paneles',
  de: 'Panelgröße ändern',
  zh: '调整面板大小',
};
const resolveLocale = createLocaleResolver(['en', 'fr', 'es', 'de', 'zh'] as const, 'en');

export type StandaloneSplitterOptions = Omit<SplitterProps, 'grip'>;

export function createSplitter(parent: HTMLElement, options: StandaloneSplitterOptions) {
  let current = options;
  const control = splitterElement(parent.ownerDocument, 'segment', () => current);
  const { element } = control;
  let locale = '';
  let defaultLabel = '';
  function update(next: StandaloneSplitterOptions) {
    current = next;
    const language = element.ownerDocument.documentElement.lang || 'en';
    if (language !== locale) {
      locale = language;
      defaultLabel = labels[resolveLocale(locale).language];
    }
    control.update({ dockBoundary: false, ...next, label: next.label ?? defaultLabel });
    element.className = next.className ? 'ui-splitter ' + next.className : 'ui-splitter';
    Object.assign(element.style, standaloneStyle(next));
  }
  update(options);
  parent.append(element);
  return { element, update, dispose() { control.dispose(); element.remove(); } };
}
