import type { Photocard } from '../types/kromacard';

export type CardRarityTier = 'mitica' | 'ultra-rara' | 'rara' | 'comun';

export interface RarityOption {
  id: 'all' | CardRarityTier;
  label: string;
  shortLabel: string;
  badgeClass: string;
  activeClass: string;
}

export const RARITY_OPTIONS: RarityOption[] = [
  {
    id: 'all',
    label: 'Todas las rarezas',
    shortLabel: 'Todas',
    badgeClass: 'text-slate-200',
    activeClass: 'bg-sky-500 text-slate-950 border-sky-400',
  },
  {
    id: 'mitica',
    label: 'Mítica / Limitada',
    shortLabel: 'Mítica',
    badgeClass: 'bg-amber-400/15 border-amber-400/40 text-amber-300',
    activeClass: 'bg-amber-400 text-slate-950 border-amber-300',
  },
  {
    id: 'ultra-rara',
    label: 'Ultra Rara Holo',
    shortLabel: 'Ultra Rara',
    badgeClass: 'bg-fuchsia-500/15 border-fuchsia-400/40 text-fuchsia-300',
    activeClass: 'bg-fuchsia-400 text-slate-950 border-fuchsia-300',
  },
  {
    id: 'rara',
    label: 'Rara Especial',
    shortLabel: 'Rara',
    badgeClass: 'bg-sky-500/15 border-sky-400/40 text-sky-300',
    activeClass: 'bg-sky-400 text-slate-950 border-sky-300',
  },
  {
    id: 'comun',
    label: 'Estándar',
    shortLabel: 'Estándar',
    badgeClass: 'bg-white/10 border-white/15 text-slate-300',
    activeClass: 'bg-slate-200 text-slate-950 border-white',
  },
];

export function getCardRarity(card: Photocard): {
  tier: CardRarityTier;
  label: string;
  badgeClass: string;
} {
  const ed = (card.editionLabel || '').toLowerCase();
  if (
    card.frameStyle === 'gold' ||
    card.frameStyle === 'fc-utoty' ||
    card.frameStyle === 'fc-icon' ||
    card.tradeCategory === 'edicion-limitada' ||
    ed.includes('limit') ||
    ed.includes('#01') ||
    (card.shineIntensity >= 89 && Boolean(card.customFrameId))
  ) {
    return {
      tier: 'mitica',
      label: 'Mítica',
      badgeClass: 'bg-amber-400/15 border-amber-400/40 text-amber-300',
    };
  }
  if (
    card.frameStyle === 'holo' ||
    card.frameStyle === 'fc-toty' ||
    card.frameStyle === 'fc-record-breaker' ||
    card.frameStyle === 'fc-plasma-fire' ||
    card.frameStyle === 'fireworks-gala' ||
    card.texture.startsWith('holo-') ||
    Boolean(card.customTextureUrl) ||
    card.shineIntensity >= 80
  ) {
    return {
      tier: 'ultra-rara',
      label: 'Ultra Rara',
      badgeClass: 'bg-fuchsia-500/15 border-fuchsia-400/40 text-fuchsia-300',
    };
  }
  if (
    card.frameStyle === 'stadium' ||
    card.frameStyle === 'fc-thunder' ||
    (card.frameCelebration && card.frameCelebration !== 'ninguna') ||
    (card.imageLayers && card.imageLayers.length >= 2) ||
    card.stickers.length >= 2
  ) {
    return {
      tier: 'rara',
      label: 'Rara',
      badgeClass: 'bg-sky-500/15 border-sky-400/40 text-sky-300',
    };
  }
  return {
    tier: 'comun',
    label: 'Estándar',
    badgeClass: 'bg-white/10 border-white/15 text-slate-300',
  };
}
