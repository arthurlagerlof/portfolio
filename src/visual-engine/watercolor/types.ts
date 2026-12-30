export type Color = readonly [number, number, number];
export type WashPalette = readonly [Color, Color, Color];

export interface WatercolorSettings {
  palette: WashPalette;
  wetness: number;
  diffusionSpeed: number;
  diffusionIntensity: number;
  animationSpeed: number;
  pigmentDensity: number;
  edgeAccumulation: number;
  textureIntensity: number;
  seed: number;
  showOriginal: boolean;
}

export interface WatercolorConfig extends WatercolorSettings {
  source: HTMLImageElement;
  /** Pigment of another image spreading over the source, from 0 (none) to 1 (replaced). */
  transition?: { source: HTMLImageElement; amount: number };
}
