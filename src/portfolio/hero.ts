import { WatercolorStyle } from '../visual-engine/watercolor/WatercolorStyle';
import { ScrollWetnessController } from '../visual-engine/watercolor/ScrollWetnessController';
import { defaultSettings } from '../visual-engine/watercolor/defaults';
import { settingsForActivity } from '../visual-engine/watercolor/scrollWetness';
import type { WatercolorConfig } from '../visual-engine/watercolor/types';
import { createGlass } from './glass';

const TRANSITION_MILLISECONDS = 1600;

function ramp(start: number, end: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function startHero(): () => void {
  const background = document.querySelector<HTMLElement>('.hero-background');
  const host = document.querySelector<HTMLElement>('.hero-watercolor');
  if (!background || !host) throw new Error('Missing hero watercolor elements.');

  const panel = document.querySelector<HTMLElement>('#about');
  const glass = panel && createGlass(panel, background);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const style = new WatercolorStyle();
  let current: HTMLImageElement | null = null;
  let incoming: HTMLImageElement | null = null;
  let progress = 0;
  let frame = 0;
  let mounted = false;
  let visible = true;
  let disposed = false;
  let busy = false;

  const activeImage = (): HTMLImageElement => {
    const image = background.querySelector<HTMLImageElement>('.hero-image.active');
    if (!image) throw new Error('No active hero image.');
    return image;
  };

  // The paint first turns wet, then the new colours bloom into it; drying follows.
  const config = (image: HTMLImageElement): WatercolorConfig => ({
    ...settingsForActivity(defaultSettings, Math.max(wetness.value, ramp(0, 0.4, progress))),
    source: image,
    transition: incoming ? { source: incoming, amount: ramp(0.3, 1, progress) } : undefined,
  });

  const render = (): void => {
    if (!current) return;
    glass?.show(current, incoming, ramp(0.3, 1, progress));
    if (!mounted || !visible) return;
    try {
      style.update(config(current));
    } catch (error) {
      fail(error);
    }
  };

  const wetness = new ScrollWetnessController(render, motion.matches);

  const fail = (error: unknown): void => {
    console.error('Hero watercolor rendering failed:', error);
    document.documentElement.classList.remove('watercolor-veil');
    dispose();
  };

  const finish = (): void => {
    cancelAnimationFrame(frame);
    if (!incoming) return;
    current = incoming;
    incoming = null;
    progress = 0;
    busy = false;
    // Start drying from fully wet, exactly where the transition ended.
    wetness.rewet();
    render();
    void sync();
  };

  const sync = async (): Promise<void> => {
    if (busy || disposed) return;
    busy = true;
    try {
      const image = activeImage();
      if (image === current) {
        busy = false;
        return;
      }
      await image.decode();
      if (disposed) return;
      if (!current) {
        current = image;
        await style.mount({ host, regions: [host], fit: 'cover', onError: fail }, config(image));
        if (disposed) return;
        mounted = true;
        wetness.rewet();
        style.setPaused(motion.matches || !visible);
        render();
        host.classList.add('active');
        busy = false;
        void sync();
        return;
      }
      incoming = image;
      const start = performance.now();
      const step = (now: number): void => {
        progress = Math.max(0, Math.min(1, (now - start) / TRANSITION_MILLISECONDS));
        if (progress === 1 || motion.matches) {
          finish();
          return;
        }
        render();
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    } catch (error) {
      if (!disposed) fail(error);
    }
  };

  const mutations = new MutationObserver(() => { void sync(); });
  background.querySelectorAll('.hero-image').forEach((image) => {
    mutations.observe(image, { attributes: true, attributeFilter: ['class'] });
  });

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    wetness.setVisible(visible);
    style.setPaused(!visible || motion.matches);
    render();
  });
  intersection.observe(background);

  motion.addEventListener('change', (event) => {
    wetness.setPaused(event.matches);
    if (event.matches) {
      finish();
      wetness.dry();
    }
    style.setPaused(event.matches || !visible);
  }, { signal: listeners.signal });

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    listeners.abort();
    mutations.disconnect();
    intersection.disconnect();
    wetness.destroy();
    glass?.destroy();
    host!.classList.remove('active');
    style.destroy();
  }

  wetness.setVisible(true);
  void sync();
  return dispose;
}

let disposeHero: (() => void) | null = null;
function start(): void {
  document.documentElement.dataset.watercolorStarted = 'true';
  try {
    disposeHero = startHero();
  } catch (error) {
    document.documentElement.classList.remove('watercolor-veil');
    console.error('Hero watercolor rendering failed:', error);
  }
}
window.addEventListener('pagehide', () => {
  disposeHero?.();
  disposeHero = null;
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) start();
});
start();
