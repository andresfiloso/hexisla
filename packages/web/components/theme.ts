import type { Resource, Terrain } from '@hexisla/engine';

export const SEAT_COLORS = ['#ff6b5e', '#4db5ff', '#ffc247', '#b98bff'];

export const TERRAIN: Record<Terrain, { fill: string; ink: string; label: string }> = {
  wood: { fill: '#2f6b4f', ink: '#143a2a', label: 'Wood' },
  brick: { fill: '#b05a3c', ink: '#6b2c1b', label: 'Brick' },
  sheep: { fill: '#8fbf6a', ink: '#f4f1e6', label: 'Sheep' },
  wheat: { fill: '#d8ad45', ink: '#7d5a12', label: 'Wheat' },
  ore: { fill: '#6f7c91', ink: '#39435a', label: 'Ore' },
  desert: { fill: '#c9b58c', ink: '#8c7650', label: 'Desert' },
};

export const RESOURCE_ORDER: Resource[] = ['wood', 'brick', 'sheep', 'wheat', 'ore'];

export const CARD_LABEL = {
  guard: 'Guard',
  roadworks: 'Roadworks',
  bounty: 'Bounty',
  monopoly: 'Monopoly',
  landmark: 'Landmark',
} as const;
