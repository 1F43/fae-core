/** Exposes framework-independent splitter handles and resize behavior for UI and Docking. */

export { createSplitter, type StandaloneSplitterOptions } from './standalone.js';
export { createSplitterPresentation, splitterElement } from './handle.js';
export { splitterInteraction, type SplitterProps } from './interaction.js';
export { alignedGripPath, segmentStyle, SPLITTER_THICKNESS, standaloneStyle } from './presentation.js';
