import assert from 'node:assert/strict';
import test from 'node:test';
import { coverCrop, fitImage, simulationSize } from '../src/visual-engine/watercolor/simulationSize.ts';

test('a transition image is center-cropped to the painted region', () => {
  assert.deepEqual(coverCrop(400, 400, 800, 400), [0.25, 0, 0.5, 1]);
  assert.deepEqual(coverCrop(400, 200, 400, 400), [0, 0.25, 1, 0.5]);
});

test('simulation resolution is bounded while preserving image proportions', () => {
  assert.deepEqual(simulationSize(1920, 1280), [960, 640]);
  assert.deepEqual(simulationSize(600, 1800), [320, 960]);
});

test('small and temporarily empty regions do not allocate oversized textures', () => {
  assert.deepEqual(simulationSize(240, 160), [240, 160]);
  assert.deepEqual(simulationSize(0, 0), [1, 1]);
});

test('source images are centered without stretching in differently shaped regions', () => {
  assert.deepEqual(fitImage(400, 400, 800, 400), { x: 0, y: 100, width: 400, height: 200 });
  assert.deepEqual(fitImage(400, 200, 200, 400), { x: 150, y: 0, width: 100, height: 200 });
  assert.deepEqual(fitImage(0, 0, 200, 400), { x: 0, y: 0, width: 0, height: 0 });
});

test('cover crops centered images without stretching', () => {
  assert.deepEqual(fitImage(400, 400, 800, 400, 'cover'), { x: -200, y: 0, width: 800, height: 400 });
  assert.deepEqual(fitImage(400, 200, 200, 400, 'cover'), { x: 0, y: -300, width: 400, height: 800 });
});
