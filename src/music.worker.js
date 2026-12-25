import { renderMusic } from './music.js';
onmessage = e => { const m = renderMusic(e.data); postMessage(m, [m.L.buffer, m.R.buffer]); };
