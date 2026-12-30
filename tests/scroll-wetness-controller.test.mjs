import assert from 'node:assert/strict';
import test from 'node:test';
import { ScrollWetnessController } from '../src/visual-engine/watercolor/ScrollWetnessController.ts';

test('dry pigment re-wets on scrolling and respects pause, visibility, and cleanup', () => {
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    performance: globalThis.performance,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
  };
  const window = Object.assign(new EventTarget(), { scrollY: 0 });
  const document = Object.assign(new EventTarget(), { hidden: false });
  let now = 100;
  let nextFrame = 0;
  const frames = new Map();
  Object.assign(globalThis, {
    window,
    document,
    performance: { now: () => now },
    requestAnimationFrame: (callback) => {
      frames.set(++nextFrame, callback);
      return nextFrame;
    },
    cancelAnimationFrame: (id) => frames.delete(id),
  });
  const advance = (milliseconds) => {
    now += milliseconds;
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach((callback) => callback(now));
  };
  const scroll = (distance) => {
    window.scrollY += distance;
    window.dispatchEvent(new Event('scroll'));
  };

  try {
    const changes = [];
    const controller = new ScrollWetnessController((value) => changes.push(value), false);
    controller.setVisible(true);
    advance(16);
    advance(10_000);
    assert.equal(controller.value, 0);

    advance(100);
    scroll(100);
    assert.equal(controller.value, 0);
    advance(16);
    advance(40);
    const wetting = controller.value;
    assert.ok(wetting > 0);
    advance(40);
    assert.ok(controller.value > wetting);
    advance(1000);
    const rewetted = controller.value;
    advance(100);
    assert.ok(controller.value < rewetted);

    controller.rewet();
    advance(900);
    assert.equal(controller.value, 1);
    advance(200);
    assert.ok(controller.value < 1);

    controller.setPaused(true);
    const paused = controller.value;
    advance(1000);
    scroll(100);
    assert.equal(controller.value, paused);
    controller.setPaused(false);
    controller.setVisible(false);
    scroll(100);
    assert.equal(controller.value, paused);
    controller.setVisible(true);
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    scroll(100);
    assert.equal(controller.value, paused);
    controller.destroy();
    document.hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    scroll(100);
    assert.equal(frames.size, 0);
    assert.equal(controller.value, paused);
    assert.ok(changes.length > 0);
  } finally {
    Object.assign(globalThis, previous);
  }
});
