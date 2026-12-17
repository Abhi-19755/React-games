import { useEffect } from 'react';
import type { Screen } from '../game/GameStateManager';

/** Lets a gamepad drive every menu: stick or D-pad moves the focus, A presses, B goes back. */
export function useGamepadMenu(screen: Screen) {
  useEffect(() => {
    if (screen === 'playing') return;
    let frame = 0, held = { dir: '', a: true, b: true }, repeat = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop); const g = navigator.getGamepads?.().find((x) => x?.connected && x.mapping === 'standard'); if (!g) return;
      const on = (i: number) => (g.buttons[i]?.value ?? 0) > 0.5, x = +on(15) - +on(14) || Math.round(g.axes[0]), y = +on(13) - +on(12) || Math.round(g.axes[1]), dir = x || y ? `${x},${y}` : '', now = performance.now(), dialogs = document.querySelectorAll<HTMLElement>('dialog'), root: ParentNode = dialogs[dialogs.length - 1] ?? document;
      const list = [...root.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')].filter((e) => e.getClientRects().length), here = document.activeElement as HTMLElement | null, at = here && list.includes(here) ? here : null;
      if (dir && (dir !== held.dir || now > repeat)) {
        repeat = now + (dir !== held.dir ? 380 : 130);
        if (!at) (list.find((e) => e.classList.contains('go')) ?? list[0])?.focus();
        else if (x && !y && at instanceof HTMLInputElement && at.type === 'range') { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!; set.call(at, String(Number(at.value) + x * Number(at.step || 1))); at.dispatchEvent(new Event('input', { bubbles: true })); }
        else {
          const c = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [ax, ay] = c(at);
          const best = list.filter((e) => e !== at).map((e) => { const [bx, by] = c(e), dx = bx - ax, dy = by - ay, ahead = y ? dy * y : dx * x, aside = Math.abs(y ? dx : dy); return { e, ahead, cost: ahead + aside * 2.4 }; }).filter((o) => o.ahead > 6).sort((p, q) => p.cost - q.cost)[0]; best?.e.focus(); best?.e.scrollIntoView({ block: 'nearest' });
        }
      }
      if (on(0) && !held.a) at?.click(); if (on(1) && !held.b) root.querySelector<HTMLElement>('[data-back]')?.click();
      held = { dir, a: on(0), b: on(1) };
    };
    loop(); return () => cancelAnimationFrame(frame);
  }, [screen]);
}
