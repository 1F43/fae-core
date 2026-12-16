/** Defines splitter dimensions and handle presentation shared by the browser and React controls. */

import type { SplitterProps } from './interaction.js';
export const SPLITTER_THICKNESS = 4;

export function standaloneStyle({ direction, thickness, margin = 0 }: SplitterProps) {
  const vertical = direction === 'vertical';
  const size = thickness === undefined ? 'var(--splitter-thickness)' : thickness + 'px';
  return {
    flexShrink: '0', width: vertical ? size : '100%', height: vertical ? '100%' : thickness + 'px',
    cursor: vertical ? 'ew-resize' : 'ns-resize', touchAction: 'none', zIndex: '10', display: 'flex',
    alignItems: 'center', justifyContent: 'center', margin: vertical ? `${margin}px 0` : `0 ${margin}px`,
    contain: 'strict',
  };
}

export const alignedGripPath = 'M10 5v14M14 5v14M6 9l-3 3 3 3M18 9l3 3-3 3';
export function segmentStyle(vertical: boolean, highlighted: boolean) {
  const color = highlighted ? 'var(--ui-resize-highlight, var(--splitter-active-color, var(--accent-color)))' : 'var(--ui-segment-color, var(--border-color))';
  return {
    width: vertical ? 'var(--splitter-segment-width)' : 'calc(100% - var(--splitter-segment-inset))',
    height: vertical ? 'calc(100% - var(--splitter-segment-inset))' : 'var(--splitter-segment-width)',
    borderRadius: 'var(--radius-small)',
    pointerEvents: 'none' as const,
    transition: 'background var(--motion-fast) var(--motion-easing)',
    background: `linear-gradient(to ${vertical ? 'bottom' : 'right'}, transparent, ${color} 40%, ${color} 60%, transparent)`,
  };
}
