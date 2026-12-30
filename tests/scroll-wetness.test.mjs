import assert from 'node:assert/strict';
import test from 'node:test';
import { dryActivity, scrollActivity, settingsForActivity } from '../src/visual-engine/watercolor/scrollWetness.ts';

const settings = {
  wetness: 0.9,
  diffusionIntensity: 0.8,
  diffusionSpeed: 0.7,
  animationSpeed: 1.25,
  pigmentDensity: 0.72,
  edgeAccumulation: 0.6,
  textureIntensity: 0.6,
  seed: 138,
  showOriginal: false,
  palette: [[0, 0, 0], [0.5, 0.5, 0.5], [1, 1, 1]],
};

test('faster scrolling increases activity in either direction and is capped', () => {
  assert.equal(scrollActivity(0, 100), 0);
  assert.ok(scrollActivity(100, 100) > scrollActivity(20, 100));
  assert.equal(scrollActivity(-100, 100), scrollActivity(100, 100));
  assert.equal(scrollActivity(1000, 100), 1);
});

test('wet activity dries gradually and reaches a stable rest', () => {
  const afterTwoSeconds = dryActivity(1, 2);
  assert.ok(afterTwoSeconds > 0 && afterTwoSeconds < 0.15);
  assert.ok(dryActivity(afterTwoSeconds, 2) < afterTwoSeconds);
  assert.equal(dryActivity(1, 5), 0);
});

test('all four effects increase with activity and respect the slider maximums', () => {
  const dry = settingsForActivity(settings, 0);
  const slow = settingsForActivity(settings, 0.25);
  const fast = settingsForActivity(settings, 0.8);
  for (const key of ['wetness', 'diffusionIntensity', 'diffusionSpeed', 'animationSpeed']) {
    assert.ok(dry[key] < slow[key] && slow[key] < fast[key] && fast[key] <= settings[key], key);
  }
  assert.equal(settingsForActivity({ ...settings, wetness: 0 }, 1).wetness, 0);
  assert.equal(fast.edgeAccumulation, settings.edgeAccumulation);
});
