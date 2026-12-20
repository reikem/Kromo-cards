import type { CardImageLayer, LayerFadeDirection } from '../types/kromacard';

export const MAX_IMAGE_LAYERS = 12;

export function buildLayerFilterCss(layer: CardImageLayer): string {
  const b = Number.isFinite(layer.brightness) ? layer.brightness : 100;
  const c = Number.isFinite(layer.contrast) ? layer.contrast : 100;
  const s = Number.isFinite(layer.saturate) ? layer.saturate : 100;
  const blur = Number.isFinite(layer.blur) ? layer.blur : 0;
  return `brightness(${b}%) contrast(${c}%) saturate(${s}%) blur(${blur}px)`;
}

export function buildLayerMaskCss(
  direction: LayerFadeDirection,
  strength: number
): string | undefined {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(strength) ? strength : 0));
  if (direction === 'none' || clamped <= 0) return undefined;

  // How far into the image the solid (opaque) area starts fading out
  const solidStop = Math.max(0, Math.round(100 - clamped * 0.92));

  if (direction === 'bottom') {
    return `linear-gradient(to bottom, #000 0%, #000 ${solidStop}%, transparent 100%)`;
  }
  if (direction === 'top') {
    return `linear-gradient(to top, #000 0%, #000 ${solidStop}%, transparent 100%)`;
  }
  if (direction === 'left') {
    return `linear-gradient(to left, #000 0%, #000 ${solidStop}%, transparent 100%)`;
  }
  if (direction === 'right') {
    return `linear-gradient(to right, #000 0%, #000 ${solidStop}%, transparent 100%)`;
  }
  if (direction === 'radial') {
    const inner = Math.max(10, Math.round(78 - clamped * 0.62));
    return `radial-gradient(ellipse at 50% 45%, #000 ${inner}%, transparent 100%)`;
  }
  return undefined;
}
