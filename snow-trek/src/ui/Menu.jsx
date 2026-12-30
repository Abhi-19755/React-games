import { useState } from 'react';
import { MONSTERS, NEED, ITEMS, SURVIVORS } from '../shared/rules.js';
import { SIZES } from '../shared/map.js';
import { useGame } from '../store.js';
import { leave, online, send, solo } from '../game/net.js';
let saved = ''; try { saved = localStorage.getItem('snow-name') || ''; } catch { /* storage may be blocked */ }
export function Title() {
  const { error, busy } = useGame(), [name, setName] = useState(saved), [code, setCode] = useState(''); const keep = (v) => { setName(v); try { localStorage.setItem('snow-name', v); } catch { /* not saved */ } };
  return <div className="cover title"><h1>Snow Trek</h1><p>Four survivors. Four monsters. One storm-beaten mountain, up to 16 km wide.</p>
    <label>Your name<input value={name} maxLength={16} onChange={(e) => keep(e.target.value)} placeholder="Asha" /></label>
    <div className="row"><button className="go" onClick={() => solo(name)}>Play solo</button><button className="go quiet" disabled={busy} onClick={() => online(name)}>Create a room</button><form className="join" onSubmit={(e) => { e.preventDefault(); if (code.length === 4) online(name, code); }}><input aria-label="Room code" value={code} maxLength={4} placeholder="Code" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} /><button className="go quiet" disabled={busy || code.length !== 4}>Join</button></form></div>{error && <p className="err" role="alert">{error}</p>}</div>;
}
function Side({ team, list, title, line }) {
  const { room, you } = useGame(); return <section className={team}><h2>{title}</h2><p>{line}</p><div className="picks">{list.map((c, k) => { const who = room.people.find((p) => p.team === team && p.kind === k), mine = who?.id === you; return <button key={c.id} aria-pressed={mine} disabled={who && !mine} onClick={() => send({ t: 'pick', team, kind: k })}><strong>{c.name}</strong><span>{c.blurb}</span><small>{c.kit ? c.kit.map((i) => ITEMS[i].name).join(', ') : `${c.hp} health. ${c.ability}`}</small><em>{who ? (mine ? 'You' : who.name) : room.bots ? 'Computer' : 'Empty'}</em></button>; })}</div></section>;
}
export function Lobby() {
  const { room, you, error, solo: alone } = useGame(), host = room.host === you;
  return <div className="lobby"><header><div><h1>{alone ? 'Solo game' : `Room ${room.code}`}</h1><p>{alone ? 'Computer players fill the other seven places.' : 'Give friends this code. They open the same address and press Join.'}</p></div><button className="quiet" onClick={leave}>Leave</button></header>
    <Side team="s" list={SURVIVORS} title="Survivors" line={`Find the radio beacons, repair ${NEED}, and reach the helicopter. Stay warm and fed.`} /><Side team="m" list={MONSTERS} title="Monsters" line="Hunt them in the storm before two of them get away." />
    <footer><label>Map size: <b>{room.km} km</b><input type="range" min={SIZES.min} max={SIZES.max} step="1" value={room.km} disabled={!host} onChange={(e) => send({ t: 'set', km: +e.target.value })} /></label><label className="check"><input type="checkbox" checked={room.bots} disabled={!host || alone} onChange={(e) => send({ t: 'set', bots: e.target.checked })} />Computer players fill empty places</label>{host ? <button className="go" onClick={() => send({ t: 'start' })}>Start</button> : <p>Waiting for the host to start.</p>}{error && <p className="err" role="alert">{error}</p>}</footer></div>;
}
export function Loading() { const { progress, room } = useGame(); return <div className="cover solid"><h1>Raising {room?.km} km of mountains</h1><div className="track wide"><i style={{ width: `${progress * 100}%` }} /></div></div>; }
