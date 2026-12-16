/** Checks shared state, selection, navigation, and motion behavior. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ControllableValue, LatestRequest, selectKey, selectRange } from '../dist/state.js';
import { navigationIndex, navigationKey, verticalIndex } from '../dist/navigation.js';

test('releasing control retains the last accepted value, including falsy values', () => {
  const state = new ControllableValue(3);
  assert.equal(state.set(1), true);
  assert.equal(state.sync(0), 0);
  assert.equal(state.set(2), false);
  assert.equal(state.sync(undefined), 0);
  assert.equal(state.set(4), true);
  assert.equal(state.value, 4);
});

test('stale and cancelled requests cannot finish a replacement', () => {
  const request = new LatestRequest();
  const first = request.begin();
  const second = request.begin();
  assert.ok(first.aborted);
  assert.equal(request.finish(first), false);
  assert.ok(request.pending);
  request.cancel();
  assert.ok(second.aborted);
  assert.equal(request.finish(second), false);
  assert.equal(request.pending, false);
});

test('an abort handler may start a newer request', () => {
  const request = new LatestRequest();
  let last;
  request.begin().addEventListener('abort', () => { last = request.begin(); });
  assert.ok(request.begin().aborted);
  assert.ok(request.finish(last));
  assert.equal(request.finish(last), false);
});

test('selection skips ineligible entries and preserves the input set', () => {
  const selected = new Set([0, 2]);
  assert.deepEqual([...selectKey(selected, 2, { multiple: true, toggle: true })], [0]);
  assert.deepEqual([...selectKey(selected, 1, { multiple: false, toggle: true })], [1]);
  assert.deepEqual([...selectRange(4, 1, i => i === 3 ? undefined : i, selected)], [0, 2, 1, 4]);
  assert.deepEqual([...selected], [0, 2]);
});

test('navigation handles orientation, direction and wrapping', () => {
  assert.equal(navigationIndex(navigationKey('ArrowRight', false, true), 0, 3), 2);
  assert.equal(verticalIndex('ArrowUp', 0, 3, false), 0);
  assert.equal(verticalIndex('ArrowRight', 0, 3), undefined);
  assert.equal(verticalIndex('ArrowDown', -1, 0), undefined);
});

test('motion disabled on a scope overrides a custom slide duration', async () => {
  const { readSlideTiming } = await import('../dist/motion.js');
  const styles = { '--animation-enabled': '0', '--motion-slide': '500ms' };
  const element = { ownerDocument: { defaultView: { getComputedStyle: () => ({
    getPropertyValue: key => styles[key] ?? '',
  }) } } };
  assert.equal(readSlideTiming(element).duration, 0);
  styles['--animation-enabled'] = '1';
  assert.equal(readSlideTiming(element).duration, 500);
});

test('motion preferences stay live and are shared only within the same window', async () => {
  const { prefersReducedMotion } = await import('../dist/motion.js');
  const preference = { matches: false };
  let queries = 0;
  const view = { matchMedia() { queries++; return preference; } };
  assert.equal(prefersReducedMotion(view), false);
  preference.matches = true;
  assert.equal(prefersReducedMotion(view), true);
  assert.equal(queries, 1);
  view.matchMedia = () => ({ matches: false });
  assert.equal(prefersReducedMotion(view), false);
  assert.equal(prefersReducedMotion({ matchMedia: () => ({ matches: false }) }), false);
  assert.equal(prefersReducedMotion(null), false);
});
