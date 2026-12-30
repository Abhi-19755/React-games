export type Status = 'success' | 'failure' | 'running';
export type Node<C> = (c: C) => Status;

/** Runs children in order until one does not fail. */
export const selector = <C>(...nodes: Node<C>[]): Node<C> => (c) => { for (const n of nodes) { const s = n(c); if (s !== 'failure') return s; } return 'failure'; };
/** Runs children in order while they succeed. */
export const sequence = <C>(...nodes: Node<C>[]): Node<C> => (c) => { for (const n of nodes) { const s = n(c); if (s !== 'success') return s; } return 'success'; };
export const when = <C>(test: (c: C) => boolean): Node<C> => (c) => (test(c) ? 'success' : 'failure');
export const act = <C>(run: (c: C) => Status | void): Node<C> => (c) => run(c) ?? 'success';
export interface Option<C> { score: (c: C) => number; run: Node<C> }
/** Utility choice: scores every option, adds a little variety, and runs the best one that is worth doing at all. */
export const utility = <C extends { random(): number }>(options: Option<C>[], threshold = 0.05, variety = 0.25): Node<C> => (c) => {
  let best: Option<C> | null = null, top = threshold;
  for (const o of options) { const s = o.score(c); if (s <= 0) continue; const v = s * (1 - variety + variety * 2 * c.random()); if (v > top) { top = v; best = o; } }
  return best ? best.run(c) : 'failure';
};
