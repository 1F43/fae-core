/** Checks that the Core boundary rejects framework dependencies and adapters. */

import assert from 'node:assert/strict';
import test from 'node:test';
import { checkManifest, checkSource } from '../scripts/check-boundary.mjs';

test('rejects framework types, adapter exports and indirect runtime imports', () => {
  for (const source of [
    "customElements.define('test-view', class extends HTMLElement {})",
    "export type Child = import('react').ReactNode",
    "export type { VNode } from 'vue'",
    "/// <reference types='react' />",
    "const load = () => import('@angular/core')",
    "import { helper } from '../../consumer/package.js'",
  ]) assert.ok(checkSource('dist/dialog.d.ts', source).length);
  assert.ok(checkManifest({ exports: { './element': './dist/components.js' } }).length);
  assert.ok(checkManifest({ exports: { './tabs': { import: './dist/react/tabs.js' } } }).length);
  assert.ok(checkManifest({ peerDependencies: { react: '*' } }).length);
  assert.deepEqual(checkSource('src/dialog.ts', 'export type Host = HTMLElement'), []);
});
