import '@fontsource/cinzel/500.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/500.css';
import '@fontsource/tiro-devanagari-sanskrit';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { perf } from './game/perf';
import { net } from './net/connection';
import { useGame } from './stores/game';
import { useSettings } from './stores/settings';
import './style.css';

// The browser tests read the running game through this. It exists only when the address asks for it.
if (new URLSearchParams(location.search).has('test')) Object.assign(window, { ea: { game: useGame, settings: useSettings, perf, net } });
createRoot(document.getElementById('root')!).render(<App />);
