/** Reads numeric theme values from CSS properties. */

/** Read a registered CSS length after the browser resolves relative units and calc(). */
export function themePixels(style: CSSStyleDeclaration, key: `--${string}`, fallback: number) {
  const pixels = Number.parseFloat(style.getPropertyValue(key));
  return Number.isFinite(pixels) ? pixels : fallback;
}
