/** Creates an accessible splitter handle and connects it to shared resize input. */

import { splitterInteraction, type SplitterProps } from './interaction.js';
import { alignedGripPath, segmentStyle } from './presentation.js';

export function createSplitterPresentation(doc: Document, grip: 'segment' | 'aligned') {
  const element = doc.createElement('div');
  element.className = 'ui-splitter';
  element.dataset.grip = grip;
  element.setAttribute('part', grip === 'aligned' ? 'splitter aligned-grip' : 'splitter');
  element.setAttribute('role', 'separator');
  const segment = doc.createElement('div');
  if (grip === 'aligned') {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'ui-splitter-grip');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = doc.createElementNS(ns, 'path');
    path.setAttribute('d', alignedGripPath);
    svg.append(path);
    element.append(svg);
  } else {
    element.append(segment);
  }
  function update(direction: SplitterProps['direction'], dockBoundary: boolean) {
    const vertical = direction === 'vertical';
    element.dataset.resize = vertical ? 'h' : 'v';
    element.setAttribute('aria-orientation', direction);
    if (grip === 'segment') {
      element.toggleAttribute('data-dock-boundary', dockBoundary);
      Object.assign(segment.style, segmentStyle(vertical, dockBoundary));
    }
  }
  return { element, update };
}

export function splitterElement(doc: Document, grip: 'segment' | 'aligned', props: () => SplitterProps) {
  const presentation = createSplitterPresentation(doc, grip);
  const { element } = presentation;
  const interaction = splitterInteraction((active) => element.toggleAttribute('data-active', active));
  element.onpointerdown = (event) => interaction.start(event, element, props());
  element.onkeydown = (event) => interaction.key(event, element, props());
  function update({
    direction,
    label,
    minRatio = 0.05,
    maxRatio = 0.95,
    ratio = 0.5,
    dockBoundary = true,
  }: Pick<SplitterProps, 'direction' | 'label' | 'minRatio' | 'maxRatio' | 'ratio' | 'dockBoundary'>) {
    presentation.update(direction, dockBoundary);
    element.setAttribute('aria-label', label ?? 'Resize panels');
    element.setAttribute('aria-valuemin', String(Math.round(minRatio * 100)));
    element.setAttribute('aria-valuemax', String(Math.round(maxRatio * 100)));
    element.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    const disabled = maxRatio - minRatio < 1e-9;
    element.setAttribute('aria-disabled', String(disabled));
    element.tabIndex = disabled ? -1 : 0;
  }
  function dispose() {
    element.onpointerdown = null;
    element.onkeydown = null;
    interaction.dispose();
  }
  return { element, update, cancel: interaction.cancel, dispose };
}
