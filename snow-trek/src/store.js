import { create } from 'zustand';
export const WEATHER = {
  clear: { label: 'Clear', fog: 0.00016, color: [0.50, 0.66, 0.88], sun: 1, sky: 1, snow: 0.03, wind: 0.35, cloud: 0.32 },
  snow: { label: 'Snowfall', fog: 0.0016, color: [0.56, 0.63, 0.72], sun: 0.30, sky: 0.86, snow: 0.6, wind: 0.5, cloud: 0.95 },
  storm: { label: 'Blizzard', fog: 0.0125, color: [0.50, 0.55, 0.62], sun: 0.05, sky: 0.74, snow: 1, wind: 1.5, cloud: 1.2 },
};
export const QUALITY = {
  low: { label: 'Low', dpr: 0.8, shadow: 1024, trees: 40, view: 420, flakes: 3500, post: false },
  medium: { label: 'Medium', dpr: 1, shadow: 2048, trees: 70, view: 760, flakes: 8000, post: true },
  high: { label: 'High', dpr: 1.75, shadow: 4096, trees: 110, view: 1050, flakes: 14000, post: true },
};
let quality = 'medium'; try { quality = localStorage.getItem('snow-quality') in QUALITY ? localStorage.getItem('snow-quality') : 'medium'; } catch { /* storage may be blocked */ }
export const useGame = create((set) => ({ screen: 'title', room: null, seats: [], you: null, solo: false, error: null, progress: 0, weather: 'clear', quality, sound: true, ui: null, task: null, map: false, over: null, set: (p) => set(p) }));
/** The newest server view plus what the local player is doing; read every frame, never by React. */
export const live = { view: null, me: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, mv: 0, stamina: 100, crouch: false }, others: new Map(), fx: [], smell: { until: 0, ids: [] }, slot: 0, fps: 0, menu: false };
export const seat = (id) => useGame.getState().seats.find((s) => s.id === id);
export const mySeat = () => seat(useGame.getState().you);
