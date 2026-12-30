import { createRoot } from 'react-dom/client';
import { lazy, Suspense, useReducer, useEffect, useState, type CSSProperties } from 'react';
import { weapons, kits, trials, describe } from './arsenal';
import { Duel } from './duel';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import './realm.css';
const Arena = lazy(() => import('./Arena'));
let audio: AudioContext | undefined;
function tone(f: number) {
  if (!audio || audio.state !== 'running') return;
  const o = audio.createOscillator(),
    g = audio.createGain(),
    now = audio.currentTime;
  o.type = 'triangle';
  o.frequency.value = f;
  o.frequency.exponentialRampToValueAtTime(f * 0.34, now + 0.19);
  o.connect(g).connect(audio.destination);
  g.gain.value = 0.18;
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
  o.start();
  o.stop(now + 0.27);
}
const paths = {
  sound: 'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  mute: 'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
  keys: 'M2 5h20v14H2z M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 15h8',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  arrow: 'M2 12h19m-7-7 7 7-7 7',
  check: 'M5 12l5 5 9-10',
  pause: 'M8 5v14m8-14v14',
  logo: 'M12 1l3 12-3 4-3-4z M2 7l5 12 5 4 5-4 5-12-6 9-4 4-4-4z',
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d={paths[name]} />
    </svg>
  );
}
const codes = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyC'];
function App() {
  const [id, select] = useState(0),
    [game, set] = useState<Duel | null>(null),
    [modal, show] = useState(''),
    [sound, toggle] = useState(true);
  const [, refresh] = useReducer((n) => n + 1, 0);
  const kit = kits[id],
    stage = game?.stage ?? 0,
    trial = trials[stage];
  function start(level: number) {
    if (sound && window.AudioContext) {
      audio ??= new AudioContext();
      void audio.resume();
    }
    const next = new Duel(id, level);
    next.sound = sound ? tone : () => {};
    set(next);
    show('');
  }
  function pause(value: boolean) {
    if (game) {
      game.keys.clear();
      game.paused = value;
      refresh();
    }
  }
  useEffect(() => {
    function down(e: KeyboardEvent) {
      const k = e.code;
      if (e.repeat) return;
      if (k === 'Escape') {
        if (modal) show('');
        else if (game && !game.result) pause(!game.paused);
        return;
      }
      if (modal) return;
      if (!game) {
        if (k === 'ArrowRight' || k === 'ArrowLeft') select((id + (k === 'ArrowRight' ? 1 : 3)) % 4);
        if (k === 'Enter' && !(e.target instanceof HTMLButtonElement)) start(0);
        return;
      }
      if (game.paused || game.result) return;
      if (k === 'Space') e.preventDefault();
      game.keys.add(k);
      if (k === 'Space') game.act(-2);
      if (codes.includes(k)) game.act(codes.indexOf(k));
    }
    function up(e: KeyboardEvent) {
      game?.keys.delete(e.code);
    }
    function blur() {
      if (game && !game.result) pause(true);
    }
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [game, id, modal, sound]);
  const controls = (
    <button className="plain" onClick={() => show('Controls')}>
      <Icon name="keys" /> Controls
    </button>
  );
  const guide = (
    <button className="plain" onClick={() => show('Ancient Powers')}>
      <Icon name="book" /> Power Guide
    </button>
  );
  const home = () => {
    set(null);
    show('');
  };
  return (
    <main style={{ backgroundImage: 'url(./realm/' + trial.sky + '.webp)' }}>
      {!game ? (
        <section className="lobby">
          <header>
            <strong>
              <Icon name="logo" /> Astra
            </strong>
            <nav>
              {controls}
              <button
                className="circle"
                aria-label={sound ? 'Mute' : 'Enable sound'}
                onClick={() => toggle(!sound)}
              >
                <Icon name={sound ? 'sound' : 'mute'} />
              </button>
            </nav>
          </header>
          <div className="center">
            <small>Ancient Realm</small>
            <h1>Choose Your Weapon</h1>
            <div className="cards">
              {weapons.map((w, i) => (
                <button
                  key={w.name}
                  aria-pressed={id === i}
                  onClick={() => select(i)}
                  style={{ '--hue': w.color, '--pos': (i * 100) / 3 + '%' } as CSSProperties}
                >
                  <div className="art" />
                  <i>{id === i ? <Icon name="check" /> : ['I', 'II', 'III', 'IV'][i]}</i>
                  <div className="caption">
                    <h2>{w.name}</h2>
                    <b>
                      {w.element} <span>◆</span> {w.style}
                    </b>
                  </div>
                </button>
              ))}
            </div>
            <div className="actions">
              {guide}
              <button className="gold" onClick={() => start(0)}>
                Enter Realm <Icon name="arrow" />
              </button>
            </div>
          </div>
          <footer>
            <span>← &nbsp; → &nbsp; Select weapon</span>
            <span>Enter &nbsp; / &nbsp; Begin duel</span>
          </footer>
        </section>
      ) : (
        <>
          <Suspense fallback={<div className="overlay">Entering {trial.place}…</div>}>
            <Arena key={stage} game={game} refresh={refresh} />
          </Suspense>
          <div className="hud">
            <div className="bar">
              {weapons[id].name} · {Math.ceil(game.player.hp)} HP
              <meter max={160} value={game.player.hp} />
              <div>
                {game.ward > 0 && 'Shield ' + game.ward + ' '}
                {(['armor', 'reflect', 'haste', 'evade'] as const).map((k) =>
                  game[k] > 0 ? k + ' ' + Math.ceil(game[k]) + 's ' : '',
                )}
              </div>
            </div>
            <center>
              Trial {stage + 1} / 3<br />
              {trial.place}
              <br />
              <button className="circle" aria-label="Pause" onClick={() => pause(true)}>
                <Icon name="pause" />
              </button>
            </center>
            <div className="bar">
              {trial.enemy} · {Math.ceil(game.foe.hp)} HP
              <meter max={trial.hp} value={game.foe.hp} />
              {game.stun > 0 ? 'Stunned' : game.burn > 0 ? 'Burning' : ''}
            </div>
          </div>
          <div className="tray">
            <div className="note">
              {game.warning
                ? 'Incoming strike • Block or dodge'
                : game.until > game.time
                  ? game.notice
                  : game.distance.toFixed(1) + ' m'}
            </div>
            <div className="slots">
              {kit.map((p, i) => (
                <button
                  key={p.name}
                  title={describe(p)}
                  onClick={() => game.act(i)}
                  disabled={game.cooldowns[i] > 0}
                >
                  <b>{codes[i].slice(-1)}</b>
                  {game.cooldowns[i] > 0 ? game.cooldowns[i].toFixed(1) + 's' : p.name}
                </button>
              ))}
            </div>
            <p>
              WASD &nbsp; Move　 J &nbsp; Strike　 K &nbsp; Guard　 Space &nbsp; Dodge　 Esc &nbsp; Pause
            </p>
          </div>
          {(game.result || game.paused) && (
            <div className="overlay">
              <article>
                <small>{trial.place}</small>
                <h2>
                  {game.result === 'Victory' && stage === 2
                    ? 'Realm conquered'
                    : game.result || 'Paused'}
                </h2>
                <button
                  className="gold"
                  onClick={() =>
                    game.result
                      ? start(game.result === 'Victory' ? (stage + 1) % 3 : stage)
                      : pause(false)
                  }
                >
                  {!game.result
                    ? 'Resume'
                    : game.result === 'Victory'
                      ? stage === 2
                        ? 'Play again'
                        : 'Next trial'
                      : 'Retry duel'}
                </button>
                <nav>
                  {controls}
                  {guide}
                  <button className="plain" onClick={home}>
                    Armory
                  </button>
                </nav>
              </article>
            </div>
          )}
        </>
      )}
      {modal && (
        <div className="overlay" onClick={() => show('')}>
          <article role="dialog" aria-label={modal} onClick={(e) => e.stopPropagation()}>
            <button autoFocus className="close circle" aria-label="Close" onClick={() => show('')}>
              ×
            </button>
            <small>{weapons[id].name}</small>
            <h2>{modal}</h2>
            {modal === 'Controls' ? (
              <div className="instructions">
                <p>
                  Win three duels to conquer the realm. You automatically face your opponent. Stay inside
                  the glowing ring.
                </p>
                <p>
                  <b>W A S D</b> Move across the arena
                </p>
                <p>
                  <b>J</b> Hold to attack within {weapons[id].reach} m
                </p>
                <p>
                  <b>K</b> Hold to guard against the red warning
                </p>
                <p>
                  <b>Space</b> Dodge in your movement direction
                </p>
                <p>
                  <b>1 – 5</b> Offensive powers
                </p>
                <p>
                  <b>Q E R F C</b> Defensive powers
                </p>
                <p>
                  <b>Esc</b> Pause or resume
                </p>
              </div>
            ) : (
              <div className="guide">
                {['Offense', 'Defense'].map((label, j) => (
                  <div key={label}>
                    <b>{label}</b>
                    {kit.slice(j * 5, j * 5 + 5).map((p, i) => (
                      <p key={p.name}>
                        <b>{codes[j * 5 + i].slice(-1)}</b> {p.name} · {p.cd}s cooldown
                        <br />
                        {describe(p)}
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </article>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
