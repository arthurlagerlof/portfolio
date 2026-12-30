import type { WatercolorSettings } from './types';

export const defaultSettings: WatercolorSettings = {
  palette: [[0.35, 0.65, 0.68], [0.45, 0.57, 0.76], [0.71, 0.78, 0.70]],
  wetness: 0.9,
  diffusionSpeed: 0.7,
  diffusionIntensity: 0.9,
  animationSpeed: 1.25,
  pigmentDensity: 0.72,
  edgeAccumulation: 0.6,
  textureIntensity: 0.6,
  seed: 138,
  showOriginal: false,
};
