import { BOSSES } from '../data/enemies';
import { STORY } from '../data/levels';
import { REALMS } from '../realms';
import { useGame } from '../store/gameStore';
import { usePlayer } from '../store/playerStore';
import { Back, Button, Heading, Panel, useHang } from './shared';

export function RealmSelection() {
  const { start } = useGame(), { chapter, bossesBeaten } = usePlayer(), ref = useHang();
  return <div className="screen realms" ref={ref}><Panel><Heading title="Story mode" native="कथा">Realms open in order. A boss you have beaten can be fought again on its own.</Heading><ol>{STORY.map((c, i) => { const r = REALMS[c.realm], open = i <= chapter, b = BOSSES[c.boss]; return <li key={c.realm} className={`hang ${open ? '' : 'locked'}`} style={{ ['--hue' as string]: r.accent }}><div><h2>{r.name}<span lang="sa">{r.native}</span></h2><p>{open ? r.story : 'Finish the realm before this one to open it.'}</p></div><div className="go"><Button kind={i === chapter ? 'gold' : 'plain'} disabled={!open} onClick={() => start({ mode: 'story', realm: c.realm, chapter: i })}>{i < chapter ? 'Play again' : `Enter at level ${c.level}`}</Button>{bossesBeaten.includes(c.boss) && <Button kind="text" onClick={() => start({ mode: 'boss', realm: c.realm, boss: c.boss })}>Fight {b.name}</Button>}</div></li>; })}</ol><footer><Back /></footer></Panel></div>;
}
