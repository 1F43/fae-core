/** Checks dropdown positioning within the viewport. */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getViewportClampedDropdownPosition } from '../dist/overlay.js';

const viewport = { innerWidth: 320, innerHeight: 240 };

test('opens above a corner anchor and clamps the popup within the viewport', () => {
  const anchor = { left: 280, top: 194, bottom: 222 };
  assert.deepEqual(getViewportClampedDropdownPosition(anchor, 140, { viewport, estimatedHeight: 100 }), {
    top: 92, left: 172, width: 140, maxHeight: 184,
  });
});

test('fits wide content below the anchor while preserving the viewport gap', () => {
  const anchor = { left: 2, top: 8, bottom: 32 };
  assert.deepEqual(getViewportClampedDropdownPosition(anchor, 500, { viewport }), {
    top: 34, left: 8, width: 304, maxHeight: 198,
  });
});
