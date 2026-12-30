import type { WashPalette } from '../visual-engine/watercolor/types';
import { defaultSettings } from '../visual-engine/watercolor/defaults';

export { defaultSettings };

export const images = {
  mountains: {
    label: 'Mountain landscape',
    src: '/images/2.jpg',
    alt: 'Mountains and trees in warm evening light',
  },
  winter: {
    label: 'Winter cabin',
    src: '/images/3.jpg',
    alt: 'A snow-covered cabin surrounded by trees',
  },
} as const;

export const palettes = {
  coast: {
    label: 'Coast',
    colors: defaultSettings.palette,
  },
  garden: {
    label: 'Garden',
    colors: [[0.55, 0.68, 0.51], [0.75, 0.75, 0.48], [0.60, 0.72, 0.65]],
  },
  earth: {
    label: 'Earth',
    colors: [[0.72, 0.52, 0.43], [0.83, 0.66, 0.48], [0.68, 0.62, 0.52]],
  },
} as const satisfies Record<string, { label: string; colors: WashPalette }>;

export type ImageName = keyof typeof images;
export type PaletteName = keyof typeof palettes;

