export function simulationSize(width: number, height: number): [number, number] {
  const scale = Math.min(1, 960 / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

/** Texture region (x, y, width, height in UV units) that covers a box without stretching. */
export function coverCrop(
  width: number, height: number, imageWidth: number, imageHeight: number,
): [number, number, number, number] {
  const fit = fitImage(width, height, imageWidth, imageHeight, 'cover');
  if (!fit.width || !fit.height) return [0, 0, 1, 1];
  return [(0 - fit.x) / fit.width, (0 - fit.y) / fit.height, width / fit.width, height / fit.height];
}

export function fitImage(
  width: number, height: number, imageWidth: number, imageHeight: number, fit: 'contain' | 'cover' = 'contain',
) {
  if (width <= 0 || height <= 0) return { x: 0, y: 0, width: 0, height: 0 };
  const scale = (fit === 'cover' ? Math.max : Math.min)(width / imageWidth, height / imageHeight);
  const fittedWidth = imageWidth * scale;
  const fittedHeight = imageHeight * scale;
  return {
    x: (width - fittedWidth) / 2,
    y: (height - fittedHeight) / 2,
    width: fittedWidth,
    height: fittedHeight,
  };
}
