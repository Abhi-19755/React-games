import type { Element, WeaponId } from './types';

export interface WeaponInfo {
  id: WeaponId; name: string; native: string; title: string; element: [Element, Element?]; elementName: string; color: string; hot: string;
  style: string; lore: string; art: string;
  /** Out of 10, for the selection cards. */
  stats: { power: number; speed: number; reach: number; guard: number };
  passive: { name: string; text: string };
  /** Multiplies the wielder's animation and attack speed. */
  attackSpeed: number;
}
export const WEAPONS: Record<WeaponId, WeaponInfo> = {
  sword: {
    id: 'sword', name: 'Khadga', native: 'खड्ग', title: 'Divine Sword', element: ['fire'], elementName: 'Fire', color: '#ff7a2a', hot: '#ffd08a', attackSpeed: 1,
    style: 'Balanced', art: 'Kalaripayattu and Gatka', lore: 'Forged in a fire that has not gone out. It leaves embers where it cuts.', stats: { power: 6, speed: 8, reach: 5, guard: 7 },
    passive: { name: 'Living Ember', text: 'Every fourth hit in a combo sets the enemy alight.' },
  },
  gadha: {
    id: 'gadha', name: 'Gadha', native: 'गदा', title: 'Divine Mace', element: ['earth', 'thunder'], elementName: 'Earth and Thunder', color: '#ffc33d', hot: '#fff0a8', attackSpeed: 0.95,
    style: 'Heavy', art: 'Malla Yuddha', lore: 'Raised once, it is a promise. Lowered, it is an earthquake.', stats: { power: 10, speed: 4, reach: 5, guard: 9 },
    passive: { name: 'Mountain Root', text: 'Swings cannot be interrupted by light hits, and break guard 25% faster.' },
  },
  bow: {
    id: 'bow', name: 'Dhanush', native: 'धनुष', title: 'Divine Bow', element: ['wind', 'celestial'], elementName: 'Wind and Celestial', color: '#3dffa0', hot: '#d5ffe8', attackSpeed: 1.05,
    style: 'Ranged', art: 'Dhanurveda archery', lore: 'Its string hums before the arrow is chosen.', stats: { power: 6, speed: 7, reach: 10, guard: 3 },
    passive: { name: 'Far Sight', text: 'Arrows that travel more than 14 metres deal 30% more damage.' },
  },
  spear: {
    id: 'spear', name: 'Shula', native: 'शूल', title: 'Divine Spear', element: ['ice', 'lightning'], elementName: 'Ice and Lightning', color: '#4db4ff', hot: '#d6f0ff', attackSpeed: 1,
    style: 'Long reach', art: 'Silambam', lore: 'Cold at the point and storm along the shaft.', stats: { power: 7, speed: 7, reach: 8, guard: 6 },
    passive: { name: 'Measured Distance', text: 'Hits with the outer half of the blade deal 20% more damage and chill.' },
  },
};
