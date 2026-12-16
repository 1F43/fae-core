/** Creates identifiers for DOM elements. */

export function createDomId(prefix: string): string {
  const bits = globalThis.crypto.getRandomValues(new Uint32Array(3));
  return prefix + '-' + Array.from(bits, word => word.toString(16).padStart(8, '0')).join('');
}
