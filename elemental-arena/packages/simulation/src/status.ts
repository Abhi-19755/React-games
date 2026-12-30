import type { Fighter, Status, StatusId } from './types';

export const has = (f: Fighter, id: StatusId): Status | undefined => f.statuses.find((s) => s.id === id);
/** Adds a status, or refreshes it when the new one is longer or stronger. */
export function apply(f: Fighter, id: StatusId, ticks: number, power = 1, by = -1) { if (ticks <= 0) return; const s = has(f, id); if (s) { s.left = Math.max(s.left, ticks); s.power = Math.max(s.power, power); s.by = by; } else f.statuses.push({ id, left: ticks, power, by }); }
export const clear = (f: Fighter, id: StatusId) => { f.statuses = f.statuses.filter((s) => s.id !== id); };
