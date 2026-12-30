import type { WatercolorSettings } from './types';

const FULL_ACTIVITY_SPEED = 1800;
const DRYING_SECONDS = 1;

export function scrollActivity(distance: number, elapsedMilliseconds: number): number {
  const speed = Math.abs(distance) * 1000 / Math.max(16, elapsedMilliseconds);
  return Math.min(1, speed / FULL_ACTIVITY_SPEED);
}

export function dryActivity(activity: number, elapsedSeconds: number): number {
  const remaining = activity * Math.exp(-Math.max(0, elapsedSeconds) / DRYING_SECONDS);
  return remaining < 0.01 ? 0 : remaining;
}

export function settingsForActivity(settings: WatercolorSettings, activity: number): WatercolorSettings {
  const amount = Math.max(0, Math.min(1, activity));
  const wash = 0.1 + 0.9 * amount;
  return {
    ...settings,
    wetness: settings.wetness * wash,
    diffusionIntensity: settings.diffusionIntensity * wash,
    diffusionSpeed: settings.diffusionSpeed * amount,
    animationSpeed: settings.animationSpeed * amount,
  };
}
