'use strict';
/* SV Draft Picker: take turns drafting Scarlet/Violet Pokemon from random offers. */

const DATA = window.POKEDATA;
const BY_PID = new Map(DATA.pokemon.map(p => [p.pid, p]));
const ABIL = DATA.abilities;
const SAVE_KEY = 'sv-draft-picker-v1';
const SETTINGS_KEY = 'sv-draft-picker-settings-v1';

const REGIONS = [
  { id: 'kanto', name: 'Kanto', color: '#d9483b' },
  { id: 'johto', name: 'Johto', color: '#c9a227' },
  { id: 'hoenn', name: 'Hoenn', color: '#2f8f5b' },
  { id: 'sinnoh', name: 'Sinnoh', color: '#4f6fd6' },
  { id: 'hisui', name: 'Hisui', color: '#6c8aa3' },
  { id: 'unova', name: 'Unova', color: '#5b5b66' },
  { id: 'kalos', name: 'Kalos', color: '#2a9fd6' },
  { id: 'alola', name: 'Alola', color: '#e98a2f' },
  { id: 'galar', name: 'Galar', color: '#b0379c' },
  { id: 'paldea', name: 'Paldea', color: '#8a52d6' },
];
const TYPE_COLORS = {
  normal: '#9a9a7a', fire: '#ee7f30', water: '#6890f0', electric: '#e8c020', grass: '#68b848',
  ice: '#70c8c8', fighting: '#c03028', poison: '#a040a0', ground: '#d0a850', flying: '#9080e8',
  psychic: '#f05888', bug: '#98a820', rock: '#b09838', ghost: '#705898', dragon: '#7038f8',
  dark: '#705848', steel: '#a8a8c0', fairy: '#e090c0',
};
const TYPES = Object.keys(TYPE_COLORS);
// The game each Pokémon first appeared in (PokeAPI version group id -> name)
const GAME_NAMES = {
  1: 'Red & Blue', 2: 'Yellow', 3: 'Gold & Silver', 4: 'Crystal', 5: 'Ruby & Sapphire', 6: 'Emerald',
  7: 'FireRed & LeafGreen', 8: 'Diamond & Pearl', 9: 'Platinum', 10: 'HeartGold & SoulSilver',
  11: 'Black & White', 12: 'Colosseum', 13: 'XD', 14: 'Black 2 & White 2', 15: 'X & Y',
  16: 'Omega Ruby & Alpha Sapphire', 17: 'Sun & Moon', 18: 'Ultra Sun & Ultra Moon',
  19: "Let's Go, Pikachu! & Let's Go, Eevee!", 20: 'Sword & Shield', 23: 'Brilliant Diamond & Shining Pearl',
  24: 'Legends: Arceus', 25: 'Scarlet & Violet',
  // DLC debuts count as the base game, so the clue doesn't give away that it's a DLC Pokémon
  21: 'Sword & Shield', 22: 'Sword & Shield', 26: 'Scarlet & Violet', 27: 'Scarlet & Violet',
};
const gameName = p => GAME_NAMES[p.debut] || 'Unknown';
const STAT_LABELS = [['hp', 'HP'], ['atk', 'Atk'], ['def', 'Def'], ['spa', 'SpA'], ['spd', 'SpD'], ['spe', 'Spe']];

// Abilities that only work on the Pokemon they belong to (form changes etc.). Never handed out at random.
const FORM_LOCKED = new Set(['Multitype', 'Stance Change', 'Schooling', 'Shields Down', 'Disguise', 'Battle Bond',
  'Power Construct', 'RKS System', 'Comatose', 'Gulp Missile', 'Ice Face', 'Hunger Switch', 'Zero to Hero',
  'Commander', 'Tera Shift', 'Teraform Zero', 'As One', 'Embody Aspect', 'Zen Mode']);
// Abilities that only do something with a partner next to you, so they're useless in Singles
const DOUBLES_ONLY = new Set(['Plus', 'Minus', 'Healer', 'Friend Guard', 'Telepathy', 'Symbiosis', 'Battery', 'Power Spot',
  'Receiver', 'Power of Alchemy', 'Costar', 'Hospitality', 'Curious Medicine']);
const singlesOk = (id, s) => s.allowDoubles || !DOUBLES_ONLY.has((ABIL[id] || {}).name);
const BROKEN = ['Wonder Guard', 'Huge Power', 'Pure Power', 'Shadow Tag', 'Arena Trap', 'Moody'];

const MODES = [
  { id: 'classic', name: 'Classic', desc: 'Three random Pokémon, pick one.', set: { pool: 'any', abilityRule: 'normal', mystery: false, budget: 0 } },
  { id: 'region', name: 'Region Wheel', desc: 'Spin your region wheel, then pick from three Pokémon from that region.', set: { pool: 'region', abilityRule: 'normal', mystery: false, budget: 0 } },
  { id: 'type', name: 'Type Wheel', desc: 'Spin your type wheel, then pick from three Pokémon of that type.', set: { pool: 'type', abilityRule: 'normal', mystery: false, budget: 0 } },
  { id: 'secret', name: 'Secret Abilities', desc: 'Each option rolls three random abilities. Pick a Pokémon, then choose one of its three.', set: { pool: 'any', abilityRule: 'secret', mystery: false, budget: 0 } },
  { id: 'leftover', name: 'Ability Swap', desc: 'Pick one, then give it an ability from one of the two you passed on.', set: { pool: 'any', abilityRule: 'leftover', mystery: false, budget: 0 } },
  { id: 'mystery', name: 'Mystery Box', desc: 'Only the types are shown. The Pokémon is revealed after you pick.', set: { pool: 'any', abilityRule: 'normal', mystery: true, mysteryClue: 'types', budget: 0 } },
  { id: 'stats', name: 'Stat Line', desc: 'Only the base stats are shown. Guess what it is and pick.', set: { pool: 'any', abilityRule: 'normal', mystery: true, mysteryClue: 'stats', budget: 0 } },
  { id: 'debut', name: 'Debut Game', desc: 'Only the game each Pokémon first appeared in is shown. Pick from that.', set: { pool: 'any', abilityRule: 'normal', mystery: true, mysteryClue: 'game', budget: 0 } },
  { id: 'budget', name: 'Stat Budget', desc: 'Every team has a total base-stat budget. Strong picks cost you later.', set: { pool: 'any', abilityRule: 'normal', mystery: false, budget: 3800 } },
];

const DEFAULTS = {
  mode: 'classic', players: 2, p1: 'Me', p2: 'Opponent', first: 'p1', picks: 8, choices: 3,
  pool: 'any', repeatWheel: false, hisuiSlot: false,
  abilityRule: 'normal', banBroken: false, secretCount: 3, secretPrivate: false, allowDoubles: false,
  mystery: false, mysteryClue: 'types', mysteryReveal: true, rerolls: 0, budget: 0,
  legendary: false, mythical: false, paradox: true, ultraBeast: true, stage: 'any', noDupes: true, hidePicks: 'p2',
};

let state = null;        // the running draft
let history = [];        // snapshots for undo
let spinning = false;
const animatedSpins = new Set();
let net = null;          // online connection (see "online play" below)
let privWin = null;

/* ---------------- helpers ---------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function rand(n) { // unbiased random integer 0..n-1
  const buf = new Uint32Array(1), lim = Math.floor(0x100000000 / n) * n;
  do crypto.getRandomValues(buf); while (buf[0] >= lim);
  return buf[0] % n;
}
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const art = pid => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${pid}.png`;
const artFallback = pid => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pid}.png`;
function imgTag(pid, cls = '') {
  return `<img src="${art(pid)}" class="${cls}" alt="" loading="lazy" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='${artFallback(pid)}'}">`;
}
// Mystery Box card background: a blend of the Pokémon's type colours, nothing else to go on.
const mysteryBg = types => `background:linear-gradient(135deg, ${TYPE_COLORS[types[0]]}55, ${TYPE_COLORS[types[1] || types[0]]}55), #1b1d27`;
const typeChip = t => `<span class="type" style="background:${TYPE_COLORS[t]}">${t}</span>`;
const regionName = id => (REGIONS.find(r => r.id === id) || {}).name || id;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const abilName = id => (ABIL[id] || {}).name || '?';
const abilDesc = id => (ABIL[id] || {}).desc || '';
const whose = n => /^(me|you)$/i.test(n) ? 'Your' : `${n}'s`;
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------------- sound effects ----------------
   Made on the fly with the Web Audio API, so there are no sound files to load. */
const SFX = (() => {
  const KEY = 'sv-draft-picker-muted';
  let ctx = null, out = null, muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) { }
  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C(); out = ctx.createGain(); out.gain.value = 0.55; out.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, { type = 'sine', vol = 0.2, at = 0, to = null, attack = 0.005 } = {}) {
    if (muted) return;
    const c = ac(); if (!c) return;
    const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.03);
  }
  function whoosh(dur, { vol = 0.12, from = 500, to = 2500, at = 0 } = {}) {
    if (muted) return;
    const c = ac(); if (!c) return;
    const t = c.currentTime + at, len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(out); src.start(t); src.stop(t + dur + 0.03);
  }
  return {
    unlock: () => { if (!muted) ac(); },
    get muted() { return muted; },
    setMuted(m) { muted = m; try { localStorage.setItem(KEY, m ? '1' : '0'); } catch (e) { } if (!m) ac(); },
    tick: () => { tone(1900, 0.025, { type: 'square', vol: 0.045 }); tone(170, 0.04, { type: 'triangle', vol: 0.09 }); },
    spin: () => whoosh(0.45, { vol: 0.14, from: 300, to: 2600 }),
    land: () => { tone(988, 0.7, { vol: 0.2 }); tone(1480, 0.9, { vol: 0.12, at: 0.07 }); tone(1976, 0.6, { vol: 0.05, at: 0.12 }); },
    pick: () => tone(440, 0.16, { type: 'triangle', vol: 0.28, to: 880 }),
    select: () => { tone(1320, 0.06, { type: 'square', vol: 0.05 }); tone(1760, 0.12, { vol: 0.12, at: 0.04 }); },
    flip: () => [660, 880, 1175].forEach((f, i) => tone(f, 0.35, { vol: 0.13, at: i * 0.07 })),
    reroll: () => whoosh(0.35, { vol: 0.13, from: 3000, to: 400 }),
    turn: () => { tone(784, 0.18, { vol: 0.15 }); tone(1047, 0.32, { vol: 0.15, at: 0.13 }); },
    done: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 0.8 : 0.2, { type: 'triangle', vol: 0.22, at: i * 0.15 })),
    reveal: () => { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.16, at: i * 0.09 })); whoosh(0.6, { vol: 0.08, from: 800, to: 4000 }); },
  };
})();
// browsers only allow sound after the first click or key press
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => SFX.unlock(), { capture: true }));
// Sounds for changes that can come from either player (online the other player's moves arrive as new state)
let prevSig = null;
function playStateSounds() {
  if (!state) { prevSig = null; return; }
  const s = state.settings;
  const sig = { phase: state.phase, revealed: state.revealed, turn: state.turn, picks: state.players.reduce((a, p) => a + p.team.length, 0) };
  const p = prevSig; prevSig = sig;
  if (!p) return;
  if (sig.phase === 'done' && p.phase !== 'done') SFX.done();
  else if (sig.revealed && !p.revealed) SFX.reveal();
  else if (myTurn() && sig.phase !== p.phase && (sig.phase === 'reveal' || (sig.phase === 'ability' && s.mystery && s.mysteryReveal !== false))) SFX.flip();
  else if (s.online && sig.phase !== 'done' && myTurn() && sig.turn !== p.turn) SFX.turn();
}

// Secret picks: a hidden player's team and log stay locked until "Reveal teams".
const ONLINE = () => !!(state && state.settings.online);
const me = () => (net ? net.me : null);
const myTurn = () => !ONLINE() || state.turn === me();
// Mystery Box picks are always hidden from the other player, whatever "Secret picks" says.
function hideRule(s) { return s.mystery && s.players === 2 ? 'both' : (s.hidePicks || 'none'); }
function isHidden(i) {
  if (!state || state.revealed || state.players.length < 2) return false;
  const h = hideRule(state.settings);
  if (h === 'none') return false;
  if (state.settings.online) return i !== me(); // online: you only ever see your own picks
  return h === 'both' || (h === 'p2' && i === 1);
}
const anyHidden = () => state.players.length === 2 && hideRule(state.settings) !== 'none';
const logText = (l, i) => typeof l === 'string' ? l : (isHidden(l.p) ? `${state.players[l.p].name} made a pick` : l.t);

/* ---------------- pool logic ---------------- */
function regionOf(p, s) { return p.region === 'hisui' && !s.hisuiSlot ? 'sinnoh' : p.region; }
function basePool(s) {
  return DATA.pokemon.filter(p =>
    (s.legendary || !p.legendary) && (s.mythical || !p.mythical) &&
    (s.paradox || !p.paradox) && (s.ultraBeast || !p.ultraBeast) &&
    (s.stage === 'any' || (s.stage === 'final' && p.final) || (s.stage === 'nfe' && !p.final) ||
      (s.stage === 'unevolved' && p.unevolved && !p.final)));
}
function wheelItems(s) {
  const pool = basePool(s);
  if (s.pool === 'region') {
    return REGIONS.filter(r => (r.id !== 'hisui' || s.hisuiSlot) && pool.some(p => regionOf(p, s) === r.id))
      .map(r => ({ id: r.id, label: r.name, color: r.color }));
  }
  if (s.pool === 'type') {
    return TYPES.filter(t => pool.some(p => p.types.includes(t))).map(t => ({ id: t, label: cap(t), color: TYPE_COLORS[t] }));
  }
  return [];
}
function availableWheel(pl) {
  const s = state.settings, items = wheelItems(s);
  if (s.repeatWheel) return items;
  let left = items.filter(i => !pl.wheelUsed.includes(i.id));
  if (!left.length) { pl.wheelUsed = []; left = items; } // more picks than slots: start over
  return left;
}
function abilityPool(s) {
  return Object.keys(ABIL).map(Number).filter(id => !FORM_LOCKED.has(ABIL[id].name) && !(s.banBroken && BROKEN.includes(ABIL[id].name)) && singlesOk(id, s));
}
function takenSpecies() {
  const set = new Set();
  state.players.forEach(pl => pl.team.forEach(m => set.add(BY_PID.get(m.pid).sid)));
  return set;
}
const teamBST = pl => pl.team.reduce((a, m) => a + BY_PID.get(m.pid).bst, 0);

function candidates(pl) {
  const s = state.settings;
  let pool = basePool(s);
  if (s.pool === 'region') pool = pool.filter(p => regionOf(p, s) === state.wheelResult);
  if (s.pool === 'type') pool = pool.filter(p => p.types.includes(state.wheelResult));
  const taken = s.noDupes ? takenSpecies() : new Set(pl.team.map(m => BY_PID.get(m.pid).sid));
  pool = pool.filter(p => !taken.has(p.sid));
  if (s.budget > 0) {
    const minB = Math.min(...basePool(s).map(p => p.bst));
    const left = s.picks - pl.team.length - 1;
    const cap = s.budget - teamBST(pl) - left * minB;
    pool = pool.filter(p => p.bst <= cap);
  }
  return pool;
}
function makeOffer() {
  const pl = curPlayer(), s = state.settings;
  const seen = new Set(), offer = [];
  for (const p of shuffle(candidates(pl))) {
    if (seen.has(p.sid)) continue;
    seen.add(p.sid);
    offer.push({ pid: p.pid, rand: null });
    if (offer.length >= s.choices) break;
  }
  if (s.abilityRule === 'secret') {
    const ap = abilityPool(s);
    const k = Math.max(1, Math.min(4, s.secretCount || 3));
    offer.forEach(o => { o.rand = shuffle(ap).slice(0, k); }); // k different abilities per option
  }
  state.offer = offer;
  state.phase = 'offer';
}

/* ---------------- draft flow ---------------- */
function curPlayer() { return state.players[state.turn]; }
function newDraft(s) {
  const names = [s.p1 || 'Player 1', s.p2 || 'Player 2'].slice(0, s.players);
  state = {
    settings: clone(s),
    players: names.map(n => ({ name: n, team: [], wheelUsed: [], rerolls: s.rerolls })),
    turn: s.players === 2 ? (s.first === 'random' ? rand(2) : s.first === 'p2' ? 1 : 0) : 0,
    phase: 'spin', wheelResult: null, offer: [], picked: null, log: [], revealed: false, curtainOpen: false,
  };
  history = [];
  startTurn();
}
function startTurn() {
  state.offer = []; state.picked = null; state.wheelResult = null; state.curtainOpen = false;
  if (state.settings.pool === 'any') makeOffer(); else state.phase = 'spin';
  save();
}
function snapshot() { history.push(JSON.stringify(state)); if (history.length > 60) history.shift(); }
function pick(i) {
  if (state.phase !== 'offer') return;
  snapshot();
  state.picked = i;
  if (state.settings.abilityRule === 'leftover' && state.offer.length > 1) { state.phase = 'ability'; save(); render(); return; }
  const o = state.offer[i];
  const r = randList(o);
  if (r.length > 1) { state.phase = 'secretAbility'; save(); render(); return; } // choose one of its random abilities
  finishPick(r.length ? { ability: r[0], secret: true } : { ability: null });
}
// an option's random abilities (older saves stored a single one)
const randList = o => o.rand == null ? [] : Array.isArray(o.rand) ? o.rand : [o.rand];
function chooseSecret(k) {
  const r = randList(state.offer[state.picked]);
  if (r[k] == null) return;
  finishPick({ ability: r[k], secret: true });
}
function chooseLeftover(aid, fromPid) { finishPick({ ability: aid, from: fromPid }); }
function finishPick(extra) {
  const pl = curPlayer(), o = state.offer[state.picked];
  pl.team.push({ pid: o.pid, ...extra });
  const p = BY_PID.get(o.pid);
  const s = state.settings, showOthers = !s.mystery || s.mysteryReveal !== false;
  const passed = state.offer.filter((_, j) => j !== state.picked).map(x => BY_PID.get(x.pid).name);
  let line = `${pl.name} picked ${p.name}`;
  if (state.wheelResult) line += ` (${state.settings.pool === 'region' ? regionName(state.wheelResult) : cap(state.wheelResult)})`;
  if (extra.from) line += ` with ${abilName(extra.ability)} from ${showOthers ? BY_PID.get(extra.from).name : 'a mystery option'}`;
  if (passed.length) line += showOthers ? ` · passed on ${passed.join(', ')}` : ` · passed on ${passed.length} mystery options`;
  state.log.unshift({ t: line, p: state.turn });
  // Mystery Box: let the picker see what the other options were before the turn moves on
  if (s.mystery && s.mysteryReveal !== false && !extra.from && state.offer.length > 1) { state.phase = 'reveal'; save(); render(); return; }
  advance();
}
function advance() {
  const s = state.settings;
  const full = p => p.team.length + (p.forfeits || 0) >= s.picks;
  if (state.players.every(full)) { state.phase = 'done'; state.offer = []; save(); render(); return; }
  if (state.players.length === 2) {
    const other = 1 - state.turn;
    if (!full(state.players[other])) state.turn = other;
  }
  startTurn(); render();
}
function reroll() {
  const pl = curPlayer();
  if (pl.rerolls <= 0 || state.phase !== 'offer') return;
  snapshot();
  pl.rerolls--;
  state.log.unshift({ t: `${pl.name} used a reroll`, p: state.turn });
  makeOffer(); save(); render();
}
function undo() {
  if (spinning || !history.length) return;
  state = JSON.parse(history.pop());
  save(); render();
}

function skipEmpty() {
  if (state.phase !== 'offer' || state.offer.length) return;
  snapshot(); const pl = curPlayer();
  pl.forfeits = (pl.forfeits || 0) + 1;
  state.log.unshift(`${pl.name} had no options and lost that pick`);
  advance();
}

// Every change to the draft goes through act(). Online, the guest sends it to the host,
// the host applies it and sends the new state back, so both screens stay identical.
const TURN_ACTIONS = new Set(['pick', 'leftover', 'secret', 'spin', 'reroll', 'skip', 'curtain', 'continue']);
function act(type, args = {}) {
  const a = { type, ...args };
  ({ pick: SFX.pick, leftover: SFX.select, secret: SFX.select, reroll: SFX.reroll, continue: SFX.select, curtain: SFX.select, undo: SFX.select }[type] || (() => { }))();
  if (net && net.role === 'guest') { netSend({ type: 'action', action: a }); return; }
  applyAction(a, net ? net.me : null);
}
function applyAction(a, from) {
  if (!state) return;
  if (from != null && TURN_ACTIONS.has(a.type) && from !== state.turn) return;
  switch (a.type) {
    case 'pick': if (state.offer[a.i]) pick(a.i); break;
    case 'leftover': if (state.phase === 'ability') chooseLeftover(+a.aid, +a.src); break;
    case 'secret': if (state.phase === 'secretAbility') chooseSecret(+a.k); break;
    case 'spin': doSpin(); break;
    case 'reroll': reroll(); break;
    case 'continue': if (state.phase === 'reveal') advance(); break;
    case 'skip': skipEmpty(); break;
    case 'undo': undo(); break;
    case 'curtain': state.curtainOpen = true; save(); break;
    case 'reveal': state.revealed = true; save(); break;
    case 'again': if (state.phase === 'done') newDraft(state.settings); break;
  }
  render(); broadcast();
}

/* ---------------- persistence ---------------- */
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ state, history })); } catch (e) { /* storage full or blocked */ }
  renderPrivate();
}
function load() {
  try { const raw = JSON.parse(localStorage.getItem(SAVE_KEY)); if (raw && raw.state) { state = raw.state; history = raw.history || []; } } catch (e) { state = null; }
  if (state && state.spinAnim) animatedSpins.add(state.spinAnim.id); // don't replay an old spin on reload
}
function loadSettings() {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}) }; } catch (e) { return { ...DEFAULTS }; }
}
function saveSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) { } }

/* ---------------- rendering: shared pieces ---------------- */
function statsHTML(p) {
  const rows = STAT_LABELS.map(([k, l]) => {
    const v = p.stats[k], pct = Math.min(100, v / 200 * 100);
    const col = v < 60 ? '#e8594f' : v < 90 ? '#f0a43a' : v < 120 ? '#d8d23a' : v < 150 ? '#5ccf6e' : '#3fc4c4';
    return `<div class="stat"><span class="k">${l}</span><span class="v">${v}</span><span class="bar"><i style="width:${pct}%;background:${col}"></i></span></div>`;
  }).join('');
  const bst = Object.values(p.stats).reduce((a, b) => a + b, 0);
  return rows + `<div class="stat total"><span class="k">Total</span><span class="v">${bst}</span><span></span></div>`;
}
function abilitiesHTML(p) {
  return `<div class="abil">${p.abilities.map(a => `<div class="a"><b>${esc(abilName(a.id))}</b>${a.hidden ? '<span class="h">Hidden</span>' : ''}<div>${esc(abilDesc(a.id))}</div></div>`).join('')}</div>`;
}
function formBody(p, hideAbilities) {
  return `${hideAbilities ? '' : `<div class="types" style="margin-bottom:6px">${p.types.map(typeChip).join('')}</div>`}${statsHTML(p)}${hideAbilities ? '' : abilitiesHTML(p)}`;
}
// Expandable details. opts.noAbilities hides the normal abilities.
function detailsHTML(p, opts = {}) {
  const hideAb = opts.noAbilities;
  let inner;
  if (p.forms && p.forms.length) {
    const all = [p, ...p.forms];
    inner = `<div class="form-tabs">${all.map((f, i) => `<button class="${i ? '' : 'on'}" data-form="${i}">${esc(i ? f.name : 'Base')}</button>`).join('')}</div>` +
      all.map((f, i) => `<div class="form-body ${i ? 'hidden' : ''}" data-form-body="${i}">${formBody(f, hideAb)}</div>`).join('');
  } else {
    inner = formBody(p, true) + (hideAb ? '' : abilitiesHTML(p));
  }
  const label = opts.label || (hideAb ? 'Stats' : 'Stats & abilities');
  return `<details class="more"${opts.open ? ' open' : ''}><summary>${label}</summary>${inner}</details>`;
}

/* ---------------- rendering: setup ---------------- */
function renderSetup() {
  const s = loadSettings();
  const app = $('#app');
  app.innerHTML = `
    <div class="join-box"><b>Joining a friend's online game?</b>
      <label>Code <input id="join-code" maxlength="5" style="width:90px;text-transform:uppercase" placeholder="ABCDE"></label>
      <label>Your name <input id="join-name" maxlength="20" style="width:130px"></label>
      <button class="primary" id="btn-join">Join</button>
      <span class="muted">The host picks the rules.</span></div>
    <h2>Pick a mode</h2>
    <div class="modes">${MODES.map(m => `<button class="mode ${s.mode === m.id ? 'sel' : ''}" data-mode="${m.id}"><b>${m.name}</b><span>${m.desc}</span></button>`).join('')}</div>
    <h2>Rules</h2>
    <form class="rules" id="rules" onsubmit="return false">
      <fieldset><legend>Players</legend>
        <div class="row"><label class="grow"><input type="radio" name="players" value="2"> Both of us on this screen</label></div>
        <div class="row"><label class="grow"><input type="radio" name="players" value="net"> Online: each of us on our own computer</label></div>
        <div class="row"><label class="grow"><input type="radio" name="players" value="1"> Just me (no second player)</label></div>
        <div class="row"><label>Name <input name="p1" maxlength="20" style="width:130px"></label>
          <label class="p2only localonly">vs <input name="p2" maxlength="20" style="width:130px"></label></div>
        <div class="row p2only"><label>Goes first <select name="first"><option value="p1">Player 1 (host)</option><option value="p2">Player 2</option><option value="random">Random</option></select></label></div>
        <div class="row p2only"><label>Secret picks <select name="hidePicks">
          <option value="p2">Player 2's picks are hidden</option><option value="both">Both players' picks are hidden</option>
          <option value="none">Nothing hidden</option></select></label></div>
        <p class="hint netonly">Online: unless you pick "Nothing hidden", each of you only sees your own picks. You both see the spins and the options.</p>
        <p class="hint p2only localonly">Hidden picks show as locked slots, and that player's options sit behind a cover only they open, until "Reveal teams" at the end.</p>
        <div class="row"><label>Pokémon per team <input type="number" name="picks" min="1" max="12"></label>
          <label>Options per turn <input type="number" name="choices" min="2" max="6"></label></div>
      </fieldset>
      <fieldset><legend>Where the options come from</legend>
        <div class="radio-group">
          <label><input type="radio" name="pool" value="any"> Any Pokémon in the game</label>
          <label><input type="radio" name="pool" value="region"> Spin a region wheel</label>
          <label><input type="radio" name="pool" value="type"> Spin a type wheel</label>
        </div>
        <div class="row wheelonly"><label><input type="checkbox" name="repeatWheel"> Allow the same wheel result twice</label></div>
        <div class="row regiononly"><label><input type="checkbox" name="hisuiSlot"> Hisui gets its own slot</label></div>
        <p class="hint wheelonly">Each player has their own wheel, so you both have the same chances. With repeats off, a result is taken off that player's wheel once they land on it.</p>
        <p class="hint regiononly">Regional forms count for their region (Alolan Vulpix is Alola). With Hisui off, Hisuian Pokémon count as Sinnoh.</p>
      </fieldset>
      <fieldset><legend>Abilities</legend>
        <div class="radio-group">
          <label><input type="radio" name="abilityRule" value="normal"> Normal abilities</label>
          <label><input type="radio" name="abilityRule" value="secret"> Random abilities: pick the Pokémon, then one of its random abilities</label>
          <label><input type="radio" name="abilityRule" value="leftover"> Take an ability from the ones you passed on</label>
        </div>
        <div class="row abilonly"><label><input type="checkbox" name="allowDoubles"> Allow Doubles-only abilities</label></div>
        <p class="hint abilonly">Off: abilities that only help a partner (${[...DOUBLES_ONLY].join(', ')}) never come up.</p>
        <div class="row secretonly"><label>Random abilities per option <input type="number" name="secretCount" min="1" max="4"></label></div>
        <div class="row secretonly"><label><input type="checkbox" name="secretPrivate"> Only show the ability names in the private window (for screen sharing)</label></div>
        <div class="row secretonly"><label><input type="checkbox" name="banBroken"> No game-breaking abilities</label></div>
        <p class="hint secretonly">Banned when ticked: ${BROKEN.join(', ')}. Form-change abilities (Disguise, Zen Mode and so on) are never handed out.</p>
      </fieldset>
      <fieldset><legend>Extra twists</legend>
        <div class="row"><label><input type="checkbox" name="mystery"> Mystery Box (the Pokémon stays hidden until picked)</label></div>
        <div class="row mysteryonly"><label>Clue <select name="mysteryClue">
          <option value="types">Types only</option><option value="game">Game it first appeared in</option>
          <option value="both">Types and game</option><option value="stats">Base stats only</option></select></label></div>
        <div class="row mysteryonly"><label><input type="checkbox" name="mysteryReveal"> After you pick, see what the other options were (only you)</label></div>
        <p class="hint" id="myst-hide-hint">With Mystery Box on, each player's picks stay hidden from the other until "Reveal teams".</p>
        <div class="row"><label>Rerolls per player <input type="number" name="rerolls" min="0" max="10"></label></div>
        <div class="row"><label>Base-stat budget per team <input type="number" name="budget" min="0" step="100" style="width:90px"></label><span class="muted">0 = off</span></div>
        <p class="hint">Budget: the team's base-stat totals added together can't go over this. Around 3800 for 8 Pokémon keeps things tight.</p>
      </fieldset>
      <fieldset><legend>Which Pokémon can show up</legend>
        <div class="row"><label><input type="checkbox" name="legendary"> Legendaries</label>
          <label><input type="checkbox" name="mythical"> Mythicals</label></div>
        <div class="row"><label><input type="checkbox" name="paradox"> Paradox Pokémon</label>
          <label><input type="checkbox" name="ultraBeast"> Ultra Beasts</label></div>
        <div class="row"><label>Evolution <select name="stage">
          <option value="any">Any stage</option><option value="final">Fully evolved only</option>
          <option value="nfe">Not fully evolved</option><option value="unevolved">First stage only (can still evolve)</option></select></label></div>
        <div class="row"><label><input type="checkbox" name="noDupes"> Nobody gets the same Pokémon (across both teams)</label></div>
      </fieldset>
    </form>
    <div class="start-bar"><span class="pool-count" id="pool-count"></span><button class="primary" id="btn-start">Start draft</button></div>`;

  const form = $('#rules');
  const fill = v => {
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === 'radio') el.checked = (el.name === 'players' && v.online ? 'net' : String(v[el.name])) === el.value;
      else if (el.type === 'checkbox') el.checked = !!v[el.name];
      else el.value = v[el.name];
    }
  };
  const read = () => {
    const v = { ...s };
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === 'radio') {
        if (!el.checked) continue;
        if (el.name === 'players') { v.online = el.value === 'net'; v.players = v.online ? 2 : +el.value; }
        else v[el.name] = el.value;
      }
      else if (el.type === 'checkbox') v[el.name] = el.checked;
      else if (el.type === 'number') v[el.name] = Math.max(+el.min || 0, Math.min(+el.max || 1e9, parseInt(el.value, 10) || 0));
      else v[el.name] = el.value.trim();
    }
    if (v.choices < 2) v.choices = 2;
    if (v.picks < 1) v.picks = 1;
    return v;
  };
  const sync = () => {
    const v = read();
    form.querySelectorAll('.p2only').forEach(e => e.classList.toggle('hidden', v.players !== 2));
    form.querySelectorAll('.localonly').forEach(e => { if (v.online) e.classList.add('hidden'); });
    form.querySelectorAll('.netonly').forEach(e => e.classList.toggle('hidden', !v.online));
    form.querySelectorAll('.mysteryonly').forEach(e => e.classList.toggle('hidden', !v.mystery));
    $('#myst-hide-hint').classList.toggle('hidden', !(v.mystery && v.players === 2));
    $('#btn-start').textContent = v.online ? 'Host online game' : 'Start draft';
    form.querySelectorAll('.wheelonly').forEach(e => e.classList.toggle('hidden', v.pool === 'any'));
    form.querySelectorAll('.regiononly').forEach(e => e.classList.toggle('hidden', v.pool !== 'region'));
    form.querySelectorAll('.abilonly').forEach(e => e.classList.toggle('hidden', v.abilityRule === 'normal'));
    form.querySelectorAll('.secretonly').forEach(e => e.classList.toggle('hidden', v.abilityRule !== 'secret' || (e.classList.contains('p2only') && v.players !== 2)));
    const n = basePool(v).length;
    $('#pool-count').textContent = `${n} Pokémon can show up`;
    $('#btn-start').disabled = n < v.choices;
    Object.assign(s, v); saveSettings(s);
  };
  fill(s); sync();
  form.addEventListener('input', sync);
  form.addEventListener('change', sync);
  app.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
    const m = MODES.find(x => x.id === b.dataset.mode);
    Object.assign(s, read(), m.set, { mode: m.id });
    fill(s); sync();
    app.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('sel', x === b));
  }));
  $('#btn-start').addEventListener('click', () => {
    const v = read(); saveSettings(v);
    if (v.online) hostGame(v); else { newDraft(v); render(); }
  });
  $('#join-name').value = s.p1 || '';
  $('#btn-join').addEventListener('click', () => {
    const code = $('#join-code').value.trim().toUpperCase(), name = $('#join-name').value.trim() || 'Friend';
    if (code.length < 4) { $('#join-code').focus(); return; }
    joinGame(code, name);
  });
}

/* ---------------- rendering: draft ---------------- */
function render() {
  updateTopButtons();
  playStateSounds();
  if (!state) { if (net) renderLobby(); else renderSetup(); renderPrivate(); return; }
  const s = state.settings, pl = curPlayer(), app = $('#app');
  const done = state.phase === 'done';
  const tags = [];
  const modeObj = MODES.find(m => m.id === s.mode);
  if (modeObj) tags.push(modeObj.name);
  if (s.pool !== 'any') tags.push(s.repeatWheel ? 'Repeats on' : 'No repeats');
  if (s.abilityRule === 'secret' && s.mode !== 'secret') tags.push('Secret abilities');
  if (s.abilityRule === 'leftover' && s.mode !== 'leftover') tags.push('Ability swap');
  if (s.mystery && !['mystery', 'debut', 'stats'].includes(s.mode)) tags.push('Mystery');
  if (s.mystery) tags.push({ types: 'Clue: types', game: 'Clue: debut game', both: 'Clue: types + game', stats: 'Clue: base stats' }[s.mysteryClue || 'types']);
  if (s.budget) tags.push(`Budget ${s.budget}`);
  if (s.online) tags.push('Online');
  if (anyHidden()) tags.push(s.online ? 'Picks hidden from each other' : hideRule(s) === 'both' ? 'Hidden picks' : `${state.players[1].name}'s picks hidden`);
  if (s.legendary) tags.push('Legendaries'); if (s.mythical) tags.push('Mythicals');
  if (s.stage !== 'any') tags.push({ final: 'Fully evolved', nfe: 'Not fully evolved', unevolved: 'First stage' }[s.stage]);

  const anim = state.spinAnim;
  const animPending = !done && anim && !animatedSpins.has(anim.id);
  const holding = !!landHold && anim && landHold === anim.id;
  const hideOffer = spinning || animPending || holding;
  let html = '';
  if (done) {
    html += `<div class="done-box"><div><h2 style="margin:0">Draft complete</h2><span class="muted">Time to build the teams and battle.</span></div>
      <div class="actions">${(s.abilityRule === 'secret' || anyHidden()) && !state.revealed ? `<button class="primary" id="btn-reveal">${anyHidden() ? 'Reveal teams' : 'Reveal secret abilities'}</button>` : ''}
      ${anyHidden() && !state.revealed ? '' : '<button id="btn-export">Copy teams as text</button>'}${net && net.role === 'guest' ? '' : '<button id="btn-again">Same rules again</button>'}</div></div>
      <div id="export-area"></div>`;
  } else {
    const picksDone = pl.team.length;
    const who = s.online && myTurn() ? 'Your turn' : `${esc(whose(pl.name))} turn`;
    const waiting = s.online && !myTurn() ? ` · waiting for ${esc(pl.name)}` : '';
    html += `<div class="turn-banner"><div><div class="who p${state.turn}">${who}</div>
      <div class="info">Pick ${picksDone + 1} of ${s.picks}${s.budget && !isHidden(state.turn) ? ` · Budget left ${s.budget - teamBST(pl)}` : ''}${waiting}</div></div>
      <div class="tags">${hideOffer ? '' : landedChip()}${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div></div>`;
  }

  if (s.online && net && net.status !== 'connected') html += `<div class="net-warn">${esc(statusText())}</div>`;
  const showWheels = !done && s.pool !== 'any' && (state.phase === 'spin' || hideOffer);
  if (showWheels) html += `<div class="wheels">${state.players.map((p, i) => wheelBoxHTML(p, i)).join('')}</div>`;

  if (!done && !hideOffer) html += landedBanner();
  const covered = !s.online && !done && !hideOffer && state.phase !== 'spin' && isHidden(state.turn) && !state.curtainOpen;
  if (covered) html += `<div class="curtain"><div class="lock">🔒</div><h3>${esc(pl.name)}'s options are hidden</h3>
    <p class="muted">${esc(pl.name)}, click below when nobody else is looking. The options cover up again after you pick.</p>
    <button class="primary" id="btn-curtain">Show ${esc(pl.name)}'s options</button></div>`;
  else {
    if (state.phase === 'reveal' && myTurn()) {
      const got = BY_PID.get(state.offer[state.picked].pid);
      html += `<div class="reveal-bar"><div><b>You got ${esc(got.name)}!</b> <span class="muted">Here's what the other options were. Only you can see this.</span></div>
        <button class="primary" id="btn-continue">Continue</button></div>`;
    }
    if (!done && state.phase !== 'spin' && !hideOffer) html += offerHTML();
    if ((state.phase === 'ability' || state.phase === 'secretAbility') && !hideOffer) html += !myTurn()
      ? `<div class="center-msg">${esc(pl.name)} is choosing an ability…</div>`
      : state.phase === 'ability' ? leftoverHTML() : secretChoiceHTML();
    if (state.phase === 'reveal' && !myTurn()) html += `<div class="center-msg">${esc(pl.name)} is looking at their options…</div>`;
  }

  html += `<div class="teams">${state.players.map((p, i) => teamHTML(p, i)).join('')}</div>`;
  if (state.log.length) html += `<details class="log"><summary>Draft log (${state.log.length})</summary><ul>${state.log.map(l => `<li>${esc(logText(l))}</li>`).join('')}</ul></details>`;
  app.innerHTML = html;

  if (!done && s.pool !== 'any') state.players.forEach((p, i) => {
    // right after a spin, keep showing the wheel as it landed (before the result is crossed off)
    if (anim && anim.player === i && state.turn === i && state.phase !== 'spin' && state.wheelResult === anim.result && !spinning)
      drawWheel(i, anim.items, anim.end, anim.items.findIndex(it => it.id === anim.result));
    else drawWheel(i, availableWheel(p), p.lastAngle || 0);
  });
  bindDraft();
  if (animPending && !spinning) animateSpin(anim);
}
// after the wheels go away, the banner keeps showing what this turn's spin landed on
function landedChip() {
  const s = state.settings;
  if (s.pool === 'any' || !state.wheelResult || state.phase === 'spin' || spinning) return '';
  const isRegion = s.pool === 'region';
  const color = isRegion ? (REGIONS.find(r => r.id === state.wheelResult) || {}).color : TYPE_COLORS[state.wheelResult];
  const label = isRegion ? regionName(state.wheelResult) : cap(state.wheelResult);
  return `<span class="landed" style="background:${color}">${isRegion ? 'Region' : 'Type'}: ${esc(label)}</span>`;
}
// big coloured banner above the choices: what this turn's spin landed on
function landedBanner() {
  const s = state.settings;
  if (s.pool === 'any' || !state.wheelResult || state.phase === 'spin' || spinning) return '';
  const isRegion = s.pool === 'region';
  const color = isRegion ? (REGIONS.find(r => r.id === state.wheelResult) || {}).color : TYPE_COLORS[state.wheelResult];
  const label = isRegion ? regionName(state.wheelResult) : cap(state.wheelResult);
  const sub = isRegion ? `Every option this turn is from ${label}` : `Every option this turn is ${label} type`;
  return `<div class="landed-banner" style="--c:${color}">
    <div class="lb-kind">${myTurn() || !s.online ? 'You landed on' : `${esc(curPlayer().name)} landed on`}</div>
    <div class="lb-value">${esc(label)}</div><div class="lb-sub">${esc(sub)}</div></div>`;
}
function wheelBoxHTML(p, i) {
  const s = state.settings, active = i === state.turn;
  const used = s.repeatWheel ? [] : p.wheelUsed;
  const label = id => s.pool === 'region' ? regionName(id) : cap(id);
  const result = active && state.wheelResult && !spinning && !(state.spinAnim && !animatedSpins.has(state.spinAnim.id)) ? label(state.wheelResult) : '';
  const resColor = result ? (s.pool === 'region' ? (REGIONS.find(r => r.id === state.wheelResult) || {}).color : TYPE_COLORS[state.wheelResult]) : '';
  return `<div class="wheel-box ${active ? 'active' : 'inactive'}">
    <div class="wheel-title">${s.online && i === me() ? 'Your' : esc(whose(p.name))} ${s.pool} wheel</div>
    <div class="wheel-wrap"><canvas id="wheel-${i}"></canvas></div>
    <div class="wheel-result" id="wheel-result-${i}" style="--res:${resColor || 'transparent'}">${result ? esc(result) : ''}</div>
    ${active && myTurn() ? `<button class="primary" id="btn-spin" ${state.phase !== 'spin' || spinning ? 'disabled' : ''}>Spin</button>`
      : active && state.phase === 'spin' ? `<button disabled>Waiting for ${esc(p.name)} to spin</button>` : '<button disabled>Waiting</button>'}
    <div class="used">${used.map(u => `<span class="tag">${esc(label(u))}</span>`).join('')}</div>
  </div>`;
}
function offerHTML() {
  const s = state.settings, pl = curPlayer();
  if (!state.offer.length) {
    return `<div class="center-msg">No Pokémon fit the rules for this turn.${s.budget ? ' The stat budget may be too tight.' : ''}
      <br><br>${myTurn() ? '<button id="btn-skip-empty">Skip this pick</button>' : ''}</div>`;
  }
  const mine = myTurn();
  const choosing = state.phase === 'offer' && mine;
  const showPicked = !(s.online && isHidden(state.turn)); // online you never see which one they took
  const cards = state.offer.map((o, i) => {
    const p = BY_PID.get(o.pid);
    const myst = s.mystery && (state.phase === 'offer' || !mine || (s.mysteryReveal === false && i !== state.picked));
    const clue = s.mysteryClue || 'types';
    const showTypes = !myst || clue === 'types' || clue === 'both';
    const showGame = myst && (clue === 'game' || clue === 'both');
    const showStats = myst && clue === 'stats';
    const chosen = showPicked && state.picked === i, faded = showPicked && state.picked != null && !chosen;
    return `<div class="card ${chosen ? 'chosen' : ''} ${faded ? 'faded' : ''}">
      ${myst ? `<div class="art mystery-art ${showStats ? 'short' : ''}" style="${showTypes ? mysteryBg(p.types) : ''}"><span>?</span></div>` : `<div class="art">${imgTag(p.pid)}</div>`}
      <div class="meta"><div class="name">${myst ? `Mystery ${i + 1}` : esc(p.name)}</div>${myst ? '' : `<span class="bst">BST ${p.bst}</span>`}</div>
      ${showTypes ? `<div class="types">${p.types.map(typeChip).join('')}</div>` : ''}
      ${showGame ? `<div class="debut">First appeared in<b>${esc(gameName(p))}</b></div>` : ''}
      ${showStats ? `<div class="stat-clue">${statsHTML(p)}</div>` : ''}
      ${s.abilityRule === 'secret' && !myst && state.phase === 'offer' ? `<div class="secret-note">${randList(o).length > 1 ? `${randList(o).length} random abilities` : 'A random ability'}, revealed after you pick</div>` : ''}
      ${myst ? '' : detailsHTML(p, { noAbilities: s.abilityRule === 'secret', open: offerStatsOpen })}
      ${choosing ? `<button class="primary pick" data-pick="${i}">Pick ${myst ? `option ${i + 1}` : esc(p.name)}</button>` : ''}
    </div>`;
  }).join('');
  const rr = choosing && s.rerolls > 0 ? `<div class="row" style="justify-content:flex-end"><button id="btn-reroll" ${pl.rerolls ? '' : 'disabled'}>Reroll these (${pl.rerolls} left)</button></div>` : '';
  const head = s.online && !mine ? `<h3>${esc(pl.name)}'s options${state.phase === 'offer' ? ` · they're choosing` : ''}</h3>` : '';
  return head + rr + `<div class="offer">${cards}</div>`;
}
// Choosing one of the picked Pokémon's random abilities. Names stay in the private window unless
// this player's turn is already behind the cover (one-screen hidden picks).
function secretChoiceHTML() {
  const o = state.offer[state.picked], p = BY_PID.get(o.pid), r = randList(o);
  const showNames = isHidden(state.turn) || !state.settings.secretPrivate;
  return `<div class="ability-choice"><h3>Give ${esc(p.name)} one of its ${r.length} random abilities</h3>
    ${showNames ? '' : '<p class="muted">The abilities are in your private window. Choose there, or click the matching number here.</p>'}
    <div class="ability-options">${r.map((a, k) => `<button class="ability-opt" data-secret="${k}">
      <b>${showNames ? esc(abilName(a)) : `Ability ${k + 1}`}</b>${showNames ? `<span>${esc(abilDesc(a))}</span><small>random ability ${k + 1}</small>` : ''}</button>`).join('')}</div></div>`;
}
function leftoverHTML() {
  const picked = BY_PID.get(state.offer[state.picked].pid);
  const opts = [];
  const seen = new Set();
  const s = state.settings, masked = s.mystery && s.mysteryReveal === false;
  state.offer.forEach((o, i) => {
    if (i === state.picked) return;
    const p = BY_PID.get(o.pid);
    p.abilities.forEach(a => {
      const key = a.id;
      if (seen.has(key)) return; seen.add(key);
      opts.push({ aid: a.id, from: p.pid, fromName: masked ? `Mystery ${i + 1}` : p.name, hidden: a.hidden });
    });
  });
  // drop Doubles-only abilities, unless that would leave nothing to choose
  if (opts.some(o => singlesOk(o.aid, s))) opts.splice(0, opts.length, ...opts.filter(o => singlesOk(o.aid, s)));
  return `<div class="ability-choice"><h3>Give ${esc(picked.name)} an ability from the Pokémon you passed on</h3>
    <div class="ability-options">${opts.map(o => `<button class="ability-opt" data-aid="${o.aid}" data-from="${o.from}">
      <b>${esc(abilName(o.aid))}</b><span>${esc(abilDesc(o.aid))}</span><small>from ${esc(o.fromName)}${o.hidden ? ' (hidden ability)' : ''}</small></button>`).join('')}</div></div>`;
}
function teamHTML(p, i) {
  const s = state.settings;
  const slots = [];
  for (let k = 0; k < s.picks; k++) {
    const m = p.team[k];
    if (!m) { slots.push('<div class="slot empty">empty</div>'); continue; }
    if (isHidden(i)) { slots.push('<div class="slot locked">🔒<span>Secret pick</span></div>'); continue; }
    const mon = BY_PID.get(m.pid);
    let ab;
    if (m.ability == null) ab = 'Normal abilities';
    else if (m.secret && !state.revealed && s.secretPrivate) ab = '<b>🔒 Secret</b>';
    else ab = `<b>${esc(abilName(m.ability))}</b>`;
    slots.push(`<div class="slot"><div class="top">${imgTag(mon.pid)}<div><div class="nm">${esc(mon.name)}</div>
      <div class="types">${mon.types.map(typeChip).join('')}</div></div></div>
      <div class="ab">Ability: ${ab}</div>${detailsHTML(mon, { label: 'Stats', noAbilities: m.ability != null })}</div>`);
  }
  const bst = teamBST(p);
  return `<div class="team ${i === state.turn && state.phase !== 'done' ? 'active' : ''}">
    <div class="team-head"><span class="tname p${i}">${esc(p.name)}</span>
    <span class="muted">${p.team.length}/${s.picks}${isHidden(i) ? ' · hidden' : ` · BST ${bst}${s.budget ? ` / ${s.budget}` : ''}`}</span></div>
    <div class="slots">${slots.join('')}</div></div>`;
}
function bindDraft() {
  const app = $('#app');
  app.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => act('pick', { i: +b.dataset.pick })));
  app.querySelectorAll('[data-secret]').forEach(b => b.addEventListener('click', () => act('secret', { k: +b.dataset.secret })));
  app.querySelectorAll('[data-aid]').forEach(b => b.addEventListener('click', () => act('leftover', { aid: +b.dataset.aid, src: +b.dataset.from })));
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
  on('btn-spin', () => { if (!spinning) act('spin'); });
  on('btn-reroll', () => act('reroll'));
  on('btn-skip-empty', () => act('skip'));
  on('btn-curtain', () => act('curtain'));
  on('btn-continue', () => act('continue'));
  on('btn-reveal', () => act('reveal'));
  on('btn-export', showExport);
  on('btn-again', () => act('again'));
}
// Opening or closing the stats on one option does the same for all of them,
// and they stay that way for the next set of options.
let offerStatsOpen = false;
document.addEventListener('toggle', e => {
  const d = e.target;
  if (!(d instanceof HTMLDetailsElement) || !d.closest('.offer')) return;
  offerStatsOpen = d.open;
  document.querySelectorAll('.offer details.more').forEach(x => { if (x.open !== d.open) x.open = d.open; });
}, true);

// Delegated: form tabs inside details
document.addEventListener('click', e => {
  const b = e.target.closest('.form-tabs button');
  if (!b) return;
  const box = b.closest('details');
  box.querySelectorAll('.form-tabs button').forEach(x => x.classList.toggle('on', x === b));
  box.querySelectorAll('[data-form-body]').forEach(x => x.classList.toggle('hidden', x.dataset.formBody !== b.dataset.form));
});

function showExport() {
  const lines = [];
  state.players.forEach(p => {
    lines.push(`=== ${p.name} ===`);
    p.team.forEach(m => {
      const mon = BY_PID.get(m.pid);
      lines.push(mon.name);
      if (m.ability != null) lines.push(`Ability: ${abilName(m.ability)}`);
      else lines.push(`Abilities: ${mon.abilities.map(a => abilName(a.id) + (a.hidden ? ' (H)' : '')).join(' / ')}`);
      lines.push(`Type: ${mon.types.map(cap).join('/')} · BST ${mon.bst}`, '');
    });
  });
  const text = lines.join('\n');
  $('#export-area').innerHTML = `<textarea class="export" readonly>${esc(text)}</textarea>`;
  const ta = $('#export-area textarea'); ta.select();
  if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => { });
}

/* ---------------- wheel ---------------- */
function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16), f = c => Math.round(c + (255 - c) * amt);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
// Draws one wheel. angle = how far it has turned; winner = index of the landed slot to light up.
function drawWheel(i, items, angle, winner = -1) {
  const c = document.getElementById('wheel-' + i);
  if (!c || !items.length) return;
  const S = Math.round((c.clientWidth || 300) * 2);
  if (c.width !== S) { c.width = S; c.height = S; }
  const ctx = c.getContext('2d'), cx = S / 2, cy = S / 2;
  const R = S / 2 - S * 0.075;           // leaves room for the rim and the pointer
  const n = items.length, seg = Math.PI * 2 / n;
  ctx.clearRect(0, 0, S, S);
  // rim
  ctx.beginPath(); ctx.arc(cx, cy, R + S * 0.03, 0, Math.PI * 2);
  ctx.fillStyle = '#0c0d13'; ctx.fill();
  ctx.lineWidth = S * 0.008; ctx.strokeStyle = '#3d4258'; ctx.stroke();
  items.forEach((it, k) => {
    const a0 = k * seg + angle; // the pointer is at 3 o'clock (angle 0)
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a0 + seg); ctx.closePath();
    const g = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
    g.addColorStop(0, lighten(it.color, 0.28)); g.addColorStop(1, it.color);
    ctx.fillStyle = g; ctx.fill();
    if (winner >= 0 && k !== winner) { ctx.fillStyle = 'rgba(8,9,14,.6)'; ctx.fill(); }
    ctx.lineWidth = S * 0.004; ctx.strokeStyle = 'rgba(12,13,19,.85)'; ctx.stroke();
    // label: fixed to its slot, reading from the centre out, so it turns with the wheel and never jumps.
    // The pointer is on the right, so the winning label ends up level and easy to read.
    const mid = a0 + seg / 2;
    const maxLen = R * 0.6, maxH = Math.min(S * 0.055, 2 * Math.sin(seg / 2) * R * 0.62 * 0.78);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(mid);
    let fs = maxH; ctx.font = `800 ${fs}px "Segoe UI", system-ui, sans-serif`;
    const w = ctx.measureText(it.label).width;
    if (w > maxLen) { fs *= maxLen / w; ctx.font = `800 ${fs}px "Segoe UI", system-ui, sans-serif`; }
    ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
    const x = R * 0.9;
    ctx.lineJoin = 'round'; ctx.lineWidth = fs * 0.22; ctx.strokeStyle = 'rgba(0,0,0,.45)';
    ctx.strokeText(it.label, x, 0);
    ctx.fillStyle = winner >= 0 && k !== winner ? 'rgba(255,255,255,.5)' : '#fff';
    ctx.fillText(it.label, x, 0);
    ctx.restore();
  });
  // pegs on the rim between slots
  for (let k = 0; k < n; k++) {
    const b = k * seg + angle, pr = R + S * 0.015;
    ctx.beginPath(); ctx.arc(cx + Math.cos(b) * pr, cy + Math.sin(b) * pr, S * 0.008, 0, Math.PI * 2);
    ctx.fillStyle = '#d9dbe6'; ctx.fill();
  }
  // a soft shine over the top half
  const sh = ctx.createLinearGradient(0, cy - R, 0, cy + R);
  sh.addColorStop(0, 'rgba(255,255,255,.10)'); sh.addColorStop(.5, 'rgba(255,255,255,0)');
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = sh; ctx.fill();
  // hub
  const hr = R * 0.16, hg = ctx.createRadialGradient(cx - hr * .3, cy - hr * .3, hr * .1, cx, cy, hr);
  hg.addColorStop(0, '#3a3f55'); hg.addColorStop(1, '#15161f');
  ctx.beginPath(); ctx.arc(cx, cy, hr, 0, Math.PI * 2); ctx.fillStyle = hg; ctx.fill();
  ctx.lineWidth = S * 0.01; ctx.strokeStyle = '#e8e9f0'; ctx.stroke();
  // pointer on the right edge, pointing left into the wheel
  const pw = S * 0.045, edge = S - S * 0.012, tip = cx + R - S * 0.05;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = S * 0.015; ctx.shadowOffsetY = S * 0.004;
  ctx.beginPath(); ctx.moveTo(edge, cy - pw); ctx.lineTo(edge, cy + pw); ctx.lineTo(tip, cy); ctx.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
  ctx.beginPath(); ctx.arc(edge - pw * 0.55, cy, pw * 0.32, 0, Math.PI * 2); ctx.fillStyle = '#f2564b'; ctx.fill();
}
// redraw at the new size when the window changes
let resizeTimer = null;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (state && !spinning) render(); }, 150); });
const TAU = Math.PI * 2;
const SPIN_MS = 7500;     // how long a spin takes
const LAND_HOLD_MS = 1600; // how long the landed wheel stays up before the options appear
let landHold = null;       // id of the spin whose result is still being shown
function doSpin() {
  if (state.phase !== 'spin') return;
  const pl = curPlayer(), items = availableWheel(pl);
  const target = rand(items.length), seg = TAU / items.length;
  const jitter = (rand(1000) / 1000 - 0.5) * seg * 0.7;
  const start = pl.lastAngle || 0;
  // segment k sits under the pointer when angle = -(k + .5) * seg
  let end = -(target + 0.5) * seg + jitter;
  end = end - TAU * Math.ceil((end - start) / TAU) - TAU * (7 + rand(3));
  snapshot();
  const result = items[target].id;
  state.spinAnim = { id: Date.now().toString(36) + '-' + rand(1e9), player: state.turn, items, start, end, result };
  pl.lastAngle = ((end % TAU) + TAU) % TAU;
  state.wheelResult = result;
  if (!state.settings.repeatWheel) pl.wheelUsed.push(result);
  state.log.unshift(`${pl.name} spun ${state.settings.pool === 'region' ? regionName(result) : cap(result)}`);
  makeOffer(); save();
}
// Plays a spin on screen. Both players' apps play the same spin from the same numbers.
function animateSpin(anim) {
  animatedSpins.add(anim.id);
  if (document.hidden) { render(); return; } // tab in the background: browsers pause animations, so just show the result
  spinning = true;
  const btn = $('#btn-spin'); if (btn) btn.disabled = true;
  const dur = SPIN_MS, t0 = performance.now(), ease = t => 1 - Math.pow(1 - t, 5); // long, slow crawl at the end
  const seg = TAU / anim.items.length;
  const slotAt = a => Math.floor((((-a) % TAU) + TAU) % TAU / seg); // which slot is under the pointer
  let finished = false, lastSlot = slotAt(anim.start), lastTick = 0;
  SFX.spin();
  const finish = () => {
    if (finished) return;
    finished = true; spinning = false; SFX.land();
    landHold = anim.id; render(); // show where it landed for a moment, then swap to the options
    setTimeout(() => { if (landHold === anim.id) { landHold = null; render(); } }, LAND_HOLD_MS);
  };
  setTimeout(finish, dur + 60); // a timer ends the spin even if the browser pauses the animation
  const step = now => {
    if (finished) return;
    const t = Math.min(1, (now - t0) / dur);
    const a = anim.start + (anim.end - anim.start) * ease(t);
    drawWheel(anim.player, anim.items, a);
    const slot = slotAt(a);
    if (slot !== lastSlot) { lastSlot = slot; if (now - lastTick > 28) { lastTick = now; SFX.tick(); } } // tick per slot, slowing with the wheel
    if (t < 1) requestAnimationFrame(step); else finish();
  };
  requestAnimationFrame(step);
}

/* ---------------- private window ---------------- */
const PRIVATE_CSS = `body{margin:0;background:#12131a;color:#e8e9f0;font:15px/1.45 "Segoe UI",system-ui,sans-serif;padding:16px}
h1{font-size:18px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 8px;color:#c9b6ff}.muted{color:#9a9db0;font-size:13px}
.o{display:flex;gap:10px;align-items:center;background:#1b1d27;border:1px solid #2f3344;border-radius:10px;padding:8px 10px;margin:6px 0}
.o img{width:56px;height:56px;object-fit:contain}.o b{font-size:15px}.o .d{color:#9a9db0;font-size:13px}.ab{color:#d7c8ff;font-weight:700}
.empty{color:#9a9db0;font-style:italic}.ra{margin-top:4px}
.pick{display:block;width:100%;text-align:left;font:inherit;color:#e8e9f0;background:#232634;border:1px solid #5c4a8f;border-radius:10px;padding:10px 12px;margin:6px 0;cursor:pointer}
.pick:hover{background:#2c2840;border-color:#8f63f2}`;
function openPrivate() {
  privWin = window.open('', 'sv-draft-private', 'width=480,height=760');
  if (!privWin) { alert('The browser blocked the window. Allow pop-ups for this page and try again.'); return; }
  const d = privWin.document;
  if (!d.getElementById('root')) {
    d.open();
    d.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Private: secret abilities</title><style>${PRIVATE_CSS}</style></head><body><div id="root"></div></body></html>`);
    d.close();
  }
  renderPrivate();
  privWin.focus();
}
function renderPrivate() {
  if (!privWin || privWin.closed) return;
  const root = privWin.document.getElementById('root');
  if (!root) return;
  let h = `<h1>Private window</h1><div class="muted">Don't share this window. Share only the main draft window.</div>`;
  if (!state) { root.innerHTML = h + '<p class="empty">No draft running.</p>'; return; }
  const s = state.settings;
  if (s.abilityRule !== 'secret') { root.innerHTML = h + '<p class="empty">This draft has no secret abilities. Pick the "Secret Abilities" mode to use this window.</p>'; return; }
  const pl = curPlayer();
  if (isHidden(state.turn) && state.phase !== 'done') {
    h += `<h2>${esc(pl.name)}'s turn</h2><p class="empty">${esc(pl.name)}'s picks are secret, so their options aren't shown here.</p>`;
  } else if (state.phase === 'offer' && state.offer.length) {
    h += `<h2>${esc(whose(pl.name))} options right now</h2><p class="muted">Pick a Pokémon in the main window. Its random abilities appear here once you've picked it.</p>`;
    state.offer.forEach((o, i) => {
      const p = BY_PID.get(o.pid);
      const clue = s.mysteryClue || 'types';
      const hint = clue === 'stats' ? `BST ${p.bst}` : [clue !== 'game' ? p.types.map(cap).join('/') : '', clue !== 'types' ? gameName(p) : ''].filter(Boolean).join(', ');
      const label = s.mystery ? `Mystery ${i + 1} (${esc(hint)})` : esc(p.name);
      h += `<div class="o">${s.mystery ? '' : imgTag(p.pid)}<div><b>${label}</b><div class="d">Random abilities show here after you pick</div></div></div>`;
    });
  } else if (state.phase === 'secretAbility') {
    const o = state.offer[state.picked], p = BY_PID.get(o.pid);
    h += `<h2>Choose ${esc(p.name)}'s ability</h2>`;
    h += randList(o).map((a, k) => `<button class="pick" data-k="${k}"><span class="ab">${k + 1}. ${esc(abilName(a))}</span><div class="d">${esc(abilDesc(a))}</div></button>`).join('');
  } else if (state.phase === 'spin') {
    h += `<h2>${esc(pl.name)} is spinning…</h2><p class="empty">Options show up here after the spin.</p>`;
  } else if (state.phase === 'done') {
    h += `<h2>Draft complete</h2>`;
  }
  state.players.forEach((p, pi) => {
    if (isHidden(pi)) { h += `<h2>${esc(p.name)}'s team abilities</h2><p class="empty">Hidden until the teams are revealed.</p>`; return; }
    const secrets = p.team.filter(m => m.secret);
    h += `<h2>${esc(whose(p.name))} team abilities</h2>`;
    if (!secrets.length) { h += '<p class="empty">None yet.</p>'; return; }
    secrets.forEach(m => {
      const mon = BY_PID.get(m.pid);
      h += `<div class="o">${imgTag(mon.pid)}<div><b>${esc(mon.name)}</b><div>Ability: <span class="ab">${esc(abilName(m.ability))}</span></div><div class="d">${esc(abilDesc(m.ability))}</div></div></div>`;
    });
  });
  root.innerHTML = h;
  root.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => act('secret', { k: +b.dataset.k })));
}

/* ---------------- top bar ---------------- */
function updateTopButtons() {
  const canUndo = net && net.role === 'guest' ? net.histLen > 0 && net.status === 'connected' : history.length > 0;
  $('#btn-undo').disabled = !state || !canUndo;
  $('#btn-new').classList.toggle('hidden', !state && !net);
  $('#btn-new').textContent = net ? 'Leave online game' : 'New draft';
  const pill = $('#net-status');
  pill.classList.toggle('hidden', !net);
  if (net) { pill.textContent = `Online · ${net.code} · ${net.status === 'connected' ? 'connected' : net.status === 'error' ? 'problem' : 'not connected'}`; pill.className = 'net-pill ' + net.status; }
}
$('#btn-private').addEventListener('click', openPrivate);
const soundBtn = $('#btn-sound');
const showSound = () => { soundBtn.textContent = SFX.muted ? '🔇 Sound off' : '🔊 Sound on'; };
soundBtn.addEventListener('click', () => { SFX.setMuted(!SFX.muted); showSound(); if (!SFX.muted) SFX.select(); });
showSound();
$('#btn-undo').addEventListener('click', () => { if (!spinning) act('undo'); });
$('#btn-new').addEventListener('click', () => {
  if (spinning) return;
  if (net) { if (confirm('Leave the online game?')) leaveOnline(); return; }
  if (state && state.phase !== 'done' && !confirm('Throw away the current draft and go back to setup?')) return;
  state = null; history = []; localStorage.removeItem(SAVE_KEY); render();
});

/* ---------------- online play ----------------
   Uses PeerJS (a free public service that introduces the two browsers to each other); after that
   the two computers talk directly. The host's app holds the draft and sends it to the guest after
   every change. The other player's picks are in that data but never drawn on screen. */
const NET_KEY = 'sv-draft-picker-net-v1';
const PEER_PREFIX = 'svdraftpicker-';
function makeCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 5; i++) c += A[rand(A.length)]; return c; }
function saveNet() {
  try { if (net) localStorage.setItem(NET_KEY, JSON.stringify({ role: net.role, code: net.code, name: net.name })); else localStorage.removeItem(NET_KEY); } catch (e) { }
}
function statusText() {
  if (!net) return '';
  const base = { starting: 'Opening the room…', waiting: 'Waiting for your friend to join…', connecting: 'Connecting…', connected: 'Connected', error: 'Connection problem' }[net.status] || net.status;
  return net.msg ? `${base}. ${net.msg}` : base;
}
function setStatus(st, msg) { if (!net) return; net.status = st; net.msg = msg || ''; render(); }
function friendly(err) {
  const t = err && err.type;
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return "Can't reach the connection service. Check your internet; it will keep trying.";
  if (t === 'browser-incompatible') return 'This browser does not support online play. Try Chrome, Edge or Firefox.';
  return (err && err.message) || 'Something went wrong.';
}
function needPeer() {
  if (window.Peer) return true;
  alert('Online play could not load. Check your internet connection and reload the page.');
  return false;
}
function hostGame(settings, code) {
  if (!needPeer()) return;
  net = { role: 'host', me: 0, code: code || makeCode(), name: settings.p1 || 'Host', status: 'starting', settings, tries: 0 };
  saveNet(); startHostPeer(); render();
}
function startHostPeer() {
  const n = net;
  const peer = new Peer(PEER_PREFIX + n.code, { debug: 0 });
  n.peer = peer;
  peer.on('open', () => { if (net !== n) return; n.tries = 0; setStatus(n.conn && n.conn.open ? 'connected' : 'waiting'); });
  peer.on('connection', conn => {
    if (net !== n) { conn.close(); return; }
    if (n.conn && n.conn !== conn) try { n.conn.close(); } catch (e) { }
    n.conn = conn;
    conn.on('open', () => setStatus('connected'));
    conn.on('data', msg => { if (net === n && n.conn === conn) onHostData(msg); });
    conn.on('close', () => { if (net === n && n.conn === conn) setStatus('waiting', 'Your friend got disconnected. They can rejoin with the same code'); });
  });
  peer.on('disconnected', () => { if (net === n && !peer.destroyed) try { peer.reconnect(); } catch (e) { } });
  peer.on('error', err => {
    if (net !== n) return;
    if ((err.type === 'unavailable-id' || err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') && n.tries++ < 40) {
      try { peer.destroy(); } catch (e) { }
      setStatus('starting', err.type === 'unavailable-id' ? 'Re-opening the room' : friendly(err));
      clearTimeout(n.retry); n.retry = setTimeout(() => { if (net === n) startHostPeer(); }, 3000);
      return;
    }
    setStatus('error', friendly(err));
  });
}
function onHostData(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'hello') {
    const nm = String(msg.name || 'Friend').slice(0, 20);
    if (!state) newDraft({ ...net.settings, players: 2, online: true, p1: net.name, p2: nm });
    else if (state.players[1]) { state.players[1].name = nm; save(); }
    render(); broadcast();
  } else if (msg.type === 'action' && msg.action && typeof msg.action.type === 'string') {
    applyAction(msg.action, 1);
  }
}
function broadcast() {
  if (net && net.role === 'host' && net.conn && net.conn.open && state) net.conn.send({ type: 'state', state, histLen: history.length });
}
function joinGame(code, name) {
  if (!needPeer()) return;
  net = { role: 'guest', me: 1, code, name, status: 'connecting', tries: 0 };
  state = null; history = []; localStorage.removeItem(SAVE_KEY);
  saveNet(); startGuestPeer(); render();
}
function startGuestPeer() {
  const n = net;
  const peer = new Peer({ debug: 0 });
  n.peer = peer;
  peer.on('open', () => { if (net === n) connectGuest(n); });
  peer.on('disconnected', () => { if (net === n && !peer.destroyed) try { peer.reconnect(); } catch (e) { } });
  peer.on('error', err => {
    if (net !== n) return;
    if (err.type === 'peer-unavailable') {
      setStatus('connecting', `No game with code ${n.code} yet. Check the code and that your friend clicked "Host online game". Still trying`);
      clearTimeout(n.retry); n.retry = setTimeout(() => { if (net === n) connectGuest(n); }, 3000);
      return;
    }
    if (n.tries++ < 40 && (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error')) {
      try { peer.destroy(); } catch (e) { }
      setStatus('connecting', friendly(err));
      clearTimeout(n.retry); n.retry = setTimeout(() => { if (net === n) startGuestPeer(); }, 3000);
      return;
    }
    setStatus('error', friendly(err));
  });
}
function connectGuest(n) {
  if (!n.peer || n.peer.destroyed) return;
  const conn = n.peer.connect(PEER_PREFIX + n.code, { reliable: true });
  n.conn = conn;
  conn.on('open', () => { if (net !== n) return; setStatus('connected'); conn.send({ type: 'hello', name: n.name }); });
  conn.on('data', msg => {
    if (net !== n || !msg || msg.type !== 'state' || !msg.state) return;
    const first = !n.gotFirst; n.gotFirst = true;
    state = msg.state; n.histLen = msg.histLen || 0;
    if (first && state.spinAnim) animatedSpins.add(state.spinAnim.id);
    save(); render();
  });
  conn.on('close', () => {
    if (net !== n || n.conn !== conn) return;
    setStatus('connecting', 'Lost the connection. Reconnecting');
    clearTimeout(n.retry); n.retry = setTimeout(() => { if (net === n) connectGuest(n); }, 3000);
  });
}
function netSend(m) {
  if (net && net.conn && net.conn.open) net.conn.send(m);
  else alert('Not connected to your friend right now. Wait for it to reconnect and try again.');
}
function leaveOnline() {
  if (net) { clearTimeout(net.retry); try { net.peer && net.peer.destroy(); } catch (e) { } }
  net = null; saveNet();
  state = null; history = []; localStorage.removeItem(SAVE_KEY); render();
}
function resumeNet() { // after a page reload, rejoin the same room
  let n; try { n = JSON.parse(localStorage.getItem(NET_KEY)); } catch (e) { }
  if (!n || !window.Peer) return;
  if (n.role === 'host') { net = { role: 'host', me: 0, code: n.code, name: n.name, status: 'starting', settings: state ? state.settings : loadSettings(), tries: 0 }; startHostPeer(); }
  else { net = { role: 'guest', me: 1, code: n.code, name: n.name, status: 'connecting', tries: 0 }; startGuestPeer(); }
}
function renderLobby() {
  const app = $('#app');
  if (net.role === 'host') {
    app.innerHTML = `<div class="lobby"><h2>Hosting an online draft</h2><p>Send this code to your friend:</p>
      <div class="code">${esc(net.code)}</div><p class="status">${esc(statusText())}</p>
      <p class="muted">They open the app, type the code under "Joining a friend's online game?" and click Join.
      The draft starts as soon as they connect, using your rules.</p><button id="btn-leave">Cancel</button></div>`;
  } else {
    app.innerHTML = `<div class="lobby"><h2>Joining game ${esc(net.code)}</h2><p class="status">${esc(statusText())}</p>
      <p class="muted">${net.status === 'connected' ? 'Connected. Waiting for the draft to start…' : 'This page keeps trying on its own.'}</p><button id="btn-leave">Cancel</button></div>`;
  }
  $('#btn-leave').addEventListener('click', leaveOnline);
}

load();
resumeNet();
render();
