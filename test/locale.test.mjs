/** Checks locale scopes, language resolution, and message formatting. */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createLocaleResolver, createMessageFormatter, createLocaleScope } from '../dist/locale.js';

test('notifies subscribers once per change and isolates scopes', () => {
  const desk = createLocaleScope();
  const other = createLocaleScope('fr');
  const changes = [];
  const stop = desk.subscribe(value => changes.push(value));
  desk.setLocale('de-AT');
  desk.setLocale('de-AT');
  stop();
  desk.setLocale('zh');
  assert.deepEqual(changes, ['de-AT']);
  assert.equal(other.locale, 'fr');
  assert.equal(desk.locale, 'zh');
});

test('resolves regional tags and caches successful and fallback lookups', () => {
  const resolve = createLocaleResolver(['en', 'de'], 'en');
  assert.deepEqual(resolve('de_at'), { language: 'de', locale: 'de-AT' });
  assert.equal(resolve('de_at'), resolve('de_at'));
  for (const invalid of ['fr-FR', 'bad tag', '']) assert.deepEqual(resolve(invalid), resolve());
  assert.throws(() => createLocaleResolver(['de'], 'en'), RangeError);
});
test('formats messages with product overrides and literal missing placeholders', () => {
  const t = createMessageFormatter(new Map([['Count', '{n} tabs'], ['Empty', 'empty']]), { Empty: '' });
  assert.equal(t('Count', { n: 0 }), '0 tabs');
  assert.equal(t('Count', {}), '{n} tabs');
  assert.equal(t('Empty'), '');
  assert.equal(t('constructor'), 'constructor');
});
