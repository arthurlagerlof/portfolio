import { StyleRegistry, type StyleEngine } from '../visual-engine/StyleEngine';
import { WatercolorStyle } from '../visual-engine/watercolor/WatercolorStyle';
import type { WatercolorConfig, WatercolorSettings } from '../visual-engine/watercolor/types';
import { defaultSettings, images, palettes, type ImageName, type PaletteName } from './config';
import { settingsForActivity } from '../visual-engine/watercolor/scrollWetness';
import { ScrollWetnessController } from '../visual-engine/watercolor/ScrollWetnessController';

const registry = new StyleRegistry<{ watercolor: WatercolorConfig }>();
registry.register('watercolor', () => new WatercolorStyle());

function requiredElement<T extends HTMLElement>(id: string, type: { new(): T }): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`Missing experiment element: ${id}`);
  return element;
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

const host = requiredElement('wash-field', HTMLDivElement);
const originalImage = requiredElement('source-image', HTMLImageElement);
const sourceLink = requiredElement('source-link', HTMLAnchorElement);
const controls = requiredElement('controls', HTMLFieldSetElement);
const imageSelect = requiredElement('image', HTMLSelectElement);
const diffusion = requiredElement('diffusion', HTMLInputElement);
const intensity = requiredElement('intensity', HTMLInputElement);
const wetness = requiredElement('wetness', HTMLInputElement);
const accumulation = requiredElement('accumulation', HTMLInputElement);
const speed = requiredElement('speed', HTMLInputElement);
const palette = requiredElement('palette', HTMLSelectElement);
const original = requiredElement('original', HTMLInputElement);
const pause = requiredElement('pause', HTMLButtonElement);
const regenerate = requiredElement('regenerate', HTMLButtonElement);
const status = requiredElement('status', HTMLParagraphElement);
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

let config: WatercolorConfig | null = null;
let currentImage: ImageName = 'mountains';
let engine: StyleEngine<WatercolorConfig> | null = null;
let listeners: AbortController | null = null;
let generation = 0;
let sourceRequest = 0;
let paused = motion.matches;
let activity = paused ? 0 : 1;
let settings: WatercolorSettings = { ...defaultSettings };

function updateStatus(): void {
  const message = config?.showOriginal
    ? 'Showing the original image.'
    : paused ? 'Animation paused. You can still adjust the watercolor.'
    : !settings.animationSpeed || !settings.diffusionSpeed || !settings.diffusionIntensity || !settings.wetness
      ? 'Pigment motion is stopped by the current settings.'
      : activity === 0 ? 'The paint has dried. Scroll to re-wet it.'
      : 'Pigment is moving across the image.';
  if (status.textContent !== message) status.textContent = message;
}

function updatePause(): void {
  pause.textContent = paused ? 'Resume animation' : 'Pause animation';
  updateStatus();
  engine?.setPaused(paused);
}

function stop(): void {
  generation++;
  sourceRequest++;
  listeners?.abort();
  listeners = null;
  engine?.destroy();
  engine = null;
  controls.disabled = true;
}

async function start(): Promise<void> {
  stop();
  if (motion.matches) paused = true;
  activity = paused ? 0 : 1;
  const currentGeneration = generation;
  imageSelect.value = currentImage;
  listeners = new AbortController();
  const signal = listeners.signal;
  const style = registry.create('watercolor');
  engine = style;
  style.setPaused(paused);

  const fail = (error: Error): void => {
    console.error('Watercolor rendering failed:', error);
    stop();
    document.documentElement.classList.remove('watercolor-veil');
    status.textContent = 'Watercolor rendering is unavailable. The original image is shown instead.';
  };

  const update = (changes: Partial<WatercolorSettings>, source?: HTMLImageElement): void => {
    settings = { ...settings, ...changes };
    if (!config) return;
    try {
      config = { ...settingsForActivity(settings, activity), source: source ?? config.source };
      engine?.update(config);
      if (engine) updateStatus();
    } catch (error) {
      fail(error instanceof Error ? error : new Error(String(error)));
    }
  };

  const wetnessController = new ScrollWetnessController((value) => {
    activity = value;
    update({});
  }, paused);
  signal.addEventListener('abort', () => wetnessController.destroy(), { once: true });

  imageSelect.addEventListener('change', async () => {
    const name = imageSelect.value;
    if (!Object.prototype.hasOwnProperty.call(images, name)) {
      fail(new Error(`Unknown image: ${name}`));
      return;
    }
    const selected = name as ImageName;
    const request = ++sourceRequest;
    status.textContent = 'Loading image…';
    try {
      const image = await loadImage(images[selected].src);
      if (signal.aborted || request !== sourceRequest) return;
      currentImage = selected;
      originalImage.src = images[selected].src;
      originalImage.alt = images[selected].alt;
      sourceLink.href = images[selected].src;
      wetnessController.rewet();
      update({}, image);
      if (engine) updatePause();
    } catch (error) {
      if (signal.aborted || request !== sourceRequest) return;
      console.error('Could not load watercolor source image:', error);
      imageSelect.value = currentImage;
      status.textContent = 'The selected image could not be loaded. The previous image is still shown.';
    }
  }, { signal });
  diffusion.addEventListener('input', () => update({ diffusionSpeed: diffusion.valueAsNumber }), { signal });
  intensity.addEventListener('input', () => update({ diffusionIntensity: intensity.valueAsNumber }), { signal });
  wetness.addEventListener('input', () => update({ wetness: wetness.valueAsNumber }), { signal });
  accumulation.addEventListener('input', () => update({ edgeAccumulation: accumulation.valueAsNumber }), { signal });
  speed.addEventListener('input', () => update({ animationSpeed: speed.valueAsNumber }), { signal });
  palette.addEventListener('change', () => {
    if (!Object.prototype.hasOwnProperty.call(palettes, palette.value)) {
      fail(new Error(`Unknown palette: ${palette.value}`));
      return;
    }
    update({ palette: palettes[palette.value as PaletteName].colors });
  }, { signal });
  original.addEventListener('change', () => {
    update({ showOriginal: original.checked });
    if (engine) updatePause();
  }, { signal });
  pause.addEventListener('click', () => {
    paused = !paused;
    updatePause();
    wetnessController.setPaused(paused);
  }, { signal });
  regenerate.addEventListener('click', () => {
    if (!config) return;
    let seed = Math.floor(Math.random() * 100_000);
    if (seed % 997 === settings.seed % 997) seed = (seed + 1) % 100_000;
    update({ seed });
  }, { signal });
  motion.addEventListener('change', (event) => {
    if (event.matches) {
      paused = true;
      wetnessController.setPaused(true);
      wetnessController.dry();
      updatePause();
    }
  }, { signal });

  try {
    status.textContent = 'Loading image…';
    const source = config?.source ?? await loadImage(images[currentImage].src);
    if (currentGeneration !== generation) return;
    config = { ...settingsForActivity(settings, activity), source };
    await style.mount({ host, regions: [host], onError: fail }, config);
    if (currentGeneration !== generation) return;
    controls.disabled = false;
    updatePause();
    wetnessController.setVisible(true);
  } catch (error) {
    if (currentGeneration === generation) {
      fail(error instanceof Error ? error : new Error(String(error)));
    }
  }
}

window.addEventListener('pagehide', stop);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) void start();
});
document.documentElement.dataset.watercolorStarted = 'true';
void start();
