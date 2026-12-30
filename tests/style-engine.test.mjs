import assert from 'node:assert/strict';
import test from 'node:test';
import { StyleRegistry } from '../src/visual-engine/StyleEngine.ts';

test('registered styles are selected by name and created independently', () => {
  const registry = new StyleRegistry();
  registry.register('watercolor', () => ({ style: 'watercolor' }));
  registry.register('another-style', () => ({ style: 'another-style' }));

  const first = registry.create('watercolor');
  assert.equal(first.style, 'watercolor');
  assert.notEqual(first, registry.create('watercolor'));
  assert.equal(registry.create('another-style').style, 'another-style');
});

test('duplicate registrations and unknown styles fail explicitly', () => {
  const registry = new StyleRegistry();
  registry.register('watercolor', () => ({}));

  assert.throws(() => registry.register('watercolor', () => ({})), /already registered/);
  assert.throws(() => registry.create('missing'), /Unknown style/);
});
