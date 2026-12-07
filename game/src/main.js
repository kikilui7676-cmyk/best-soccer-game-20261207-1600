// Ember Cup Soccer — bootstrap, game loop and screen state machine.
// Canvas 1280x720, fixed-timestep simulation, keyboard + mouse controls.
// Query params: ?shot=menu|play|goal|end&seed=N renders a frozen scene
// for screenshots; ?fast=1 runs the match clock 12x for testing.
import { createInput } from './input.js';
import { createMatch, stepMatch, resetPositions, setBanner } from './world.js';
import { drawMatch, drawShotPower } from './render.js';
import {
  drawTitle, drawHowTo, drawModes, drawTeams, drawSetup, drawPause,
  drawHalf, drawFull, drawBracket, drawTable, createPens, stepPens, drawPens,
} from './ui.js';
import { createCup, cupRecordTie, createLeague, leagueRecord } from './tournament.js';
import { TEAMS, MATCH_LENGTHS } from './data.js';
import { ensureAudio, setMuted, sfx, setCrowd } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const G = {
  screen: 'title', // title|howto|modes|teams|setup|match|pause|half|full|bracket|table|pens
  mode: 'quick',
  homeId: 'ember', awayId: 'azure',
  homeForm: '2-3-1', awayForm: '3-2-1',
  difficulty: 'pro', lengthId: 'std',
  selStage: 'home',
  match: null, cup: null, league: null, pens: null, pendingCup: null,
  muted: false, fast: false, shotScene: null,
};
window.__game = G; // test hook: state, match and helpers are inspectable.

const input = createInput(canvas);
const params = new URLSearchParams(location.search);
G.fast = params.get('fast') === '1';

function lengthSeconds() {
  return (MATCH_LENGTHS.find((l) => l.id === G.lengthId) || MATCH_LENGTHS[1]).seconds;
}

function startMatch(homeId, awayId, opts = {}) {
  const home = { id: homeId, formation: G.homeForm };
  const away = { id: awayId, formation: G.awayForm };
  G.match = createMatch(home, away, {
    mode: G.mode, difficulty: G.difficulty, lengthSeconds: lengthSeconds(), ...opts,
  });
  G.screen = 'match';
  setBanner(G.match, 'KICK-OFF', `${G.match.home.name} v ${G.match.away.name}`, 1.4);
  sfx.whistle(1);
}

function startCupTie() {
  const tie = G.cup.ties.find((t) => t.score === null && (t.home.id === G.homeId || t.away.id === G.homeId));
  if (!tie) return;
  // The user always plays as team 0 (left-to-right in the first half).
  const opp = tie.home.id === G.homeId ? tie.away.id : tie.home.id;
  G.awayId = opp;
  G.pendingCup = { tie, userHome: tie.home.id === G.homeId };
  startMatch(G.homeId, opp, { mode: 'cup' });
}

function startLeagueFixture() {
  const league = G.league;
  const fx = league.rounds[league.roundIdx].find((f) => f.home.id === G.homeId || f.away.id === G.homeId);
  if (!fx) return;
  const opp = fx.home.id === G.homeId ? fx.away.id : fx.home.id;
  G.awayId = opp;
  G.currentFixture = fx;
  startMatch(G.homeId, opp, { mode: 'league' });
}

function finishMatch() {
  const m = G.match;
  if (!m) return;
  if (G.mode === 'cup' && G.cup && G.pendingCup) {
    const { tie, userHome } = G.pendingCup;
    // m.score is in the user's orientation (user = team 0).
    const ths = userHome ? m.score[0] : m.score[1];
    const tas = userHome ? m.score[1] : m.score[0];
    if (ths === tas) {
      // Drawn cup tie: settle it with a real penalty shootout later.
      G.pendingCup.draw = [ths, tas];
      return;
    }
    cupRecordTie(G.cup, tie, ths, tas);
    G.pendingCup = null;
  } else if (G.mode === 'league' && G.league && G.currentFixture) {
    const fx = G.currentFixture;
    const ths = fx.home.id === m.home.id ? m.score[0] : m.score[1];
    const tas = fx.home.id === m.home.id ? m.score[1] : m.score[0];
    leagueRecord(G.league, ths, tas);
    G.currentFixture = null;
  }
}

function resolveCupPens() {
  // The shootout decided a drawn cup tie: winner takes the tie by one.
  const p = G.pens, pc = G.pendingCup;
  if (!p || !pc) return;
  const { tie, userHome, draw } = pc;
  let [ths, tas] = draw;
  const userWonPens = p.winner === 0;
  const tieHomeWins = userHome ? userWonPens : !userWonPens;
  tie.pens = `${p.score[0]}-${p.score[1]}`;
  if (tieHomeWins) ths++; else tas++;
  cupRecordTie(G.cup, tie, ths, tas);
  G.pendingCup = null;
  G.pens = null;
}

// ---- debug hooks for the play-test harness -----------------------------------
window.__debug = {
  input: () => ({ shootHeld: input.shootHeld, shootReleased: input.shootReleased, shootPower: +input.shootPower.toFixed(2), passPressed: input.passPressed }),
  state: () => ({ screen: G.screen, score: G.match ? [...G.match.score] : null, clock: G.match ? G.match.clock : 0, half: G.match ? G.match.half : 0, mstate: G.match ? G.match.state : null }),
  scoreGoal: (team) => {
    const m = G.match;
    if (!m) return false;
    m.score[team]++;
    m.state = 'goal'; m.stateT = 0;
    setBanner(m, 'GOAL!', '', 1.2);
    return true;
  },
  endHalf: () => { const m = G.match; if (m) { m.clock = m.halfLen; } },
  endMatch: () => { const m = G.match; if (m) { m.clock = m.halfLen * 2; } },
  teleport: (x, y) => {
    const m = G.match;
    if (!m || !m.controlled) return false;
    const c = m.controlled;
    c.x = x; c.y = y;
    if (m.ball.owner && m.ball.owner.team !== c.team) { /* keep ball where it is */ }
    return true;
  },
  giveBall: () => {
    const m = G.match;
    if (!m || !m.controlled) return false;
    const c = m.controlled;
    if (m.ball.owner) m.ball.owner.hasBall = false;
    m.ball.owner = c; c.hasBall = true;
    m.ball.x = c.x + 16; m.ball.y = c.y;
    m.ball.vx = 0; m.ball.vy = 0; m.ball.vz = 0; m.ball.z = 0;
    return true;
  },
};

// ---- main loop ----------------------------------------------------------------

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const t = now / 1000;
  acc += dt;

  // Shot-charge power grows while K/L is held.
  if (input.shootHeld && G.match && G.match.state === 'play') {
    input.shootPower = Math.min(1, input.shootPower + dt * 1.15);
  }

  while (acc >= STEP) {
    acc -= STEP;
    step(STEP);
  }
  render(t);
  if (input.clicked) input.clicked = false; // unhandled clicks die here
  input.clearEdges();
}

function step(dt) {
  const m = G.match;
  if (input.mutePressed) {
    G.muted = !G.muted;
    setMuted(G.muted);
  }
  if (input.pausePressed && G.screen === 'match') { G.screen = 'pause'; sfx.click(); }
  else if (input.pausePressed && G.screen === 'pause') { G.screen = 'match'; sfx.click(); }

  switch (G.screen) {
    case 'match': {
      if (!m) { G.screen = 'title'; break; }
      if (G.shotScene) break; // frozen screenshot scene: render only
      const simDt = G.fast ? dt * 12 : dt;
      stepMatch(m, simDt, input);
      if (m.state === 'half') G.screen = 'half';
      if (m.state === 'full') { finishMatch(); G.screen = 'full'; }
      if (input.restartPressed && m.training) {
        resetPositions(m, 0);
        m.state = 'setpiece'; m.stateT = 0;
        setBanner(m, 'RESET', 'Ball back to the centre spot', 1.2);
      }
      break;
    }
    case 'pens':
      if (G.pens) stepPens(G.pens, dt, input);
      break;
    default:
      break;
  }
  if (input.shootReleased) input.shootReleased = false;
}

function render(t) {
  ctx.clearRect(0, 0, 1280, 720);
  switch (G.screen) {
    case 'title': {
      const a = drawTitle(ctx, G, input, t);
      if (a) { ensureAudio(); G.screen = a; }
      break;
    }
    case 'howto': {
      const a = drawHowTo(ctx, G, input);
      if (a) G.screen = a;
      break;
    }
    case 'modes': {
      const a = drawModes(ctx, G, input);
      if (a === 'pens-setup') { G.selStage = 'home'; G.screen = 'teams'; }
      else if (a) { G.selStage = 'home'; G.screen = a; }
      break;
    }
    case 'teams': {
      const a = drawTeams(ctx, G, input);
      if (a === 'teams-home') { G.selStage = 'home'; }
      else if (a === 'setup') { G.screen = 'setup'; }
      else if (a) { G.screen = a; }
      break;
    }
    case 'setup': {
      const a = drawSetup(ctx, G, input);
      if (a === 'kickoff') {
        ensureAudio();
        if (G.mode === 'cup') { G.cup = createCup(G.homeId); G.screen = 'bracket'; }
        else if (G.mode === 'league') { G.league = createLeague(G.homeId); G.screen = 'table'; }
        else if (G.mode === 'training') { startMatch(G.homeId, G.awayId, { mode: 'training' }); }
        else if (G.mode === 'pens') { G.pens = createPens(G.homeId, G.awayId, G.difficulty); G.screen = 'pens'; }
        else startMatch(G.homeId, G.awayId);
      } else if (a === 'teams') { G.screen = 'teams'; }
      else if (a) { G.screen = a; }
      break;
    }
    case 'match': {
      if (G.match) {
        drawMatch(ctx, G.match, t);
        drawShotPower(ctx, G.match, input.shootHeld ? input.shootPower : 0);
        if (G.shotScene) { /* frozen scene: no simulation side-effects needed */ }
      }
      break;
    }
    case 'pause': {
      if (G.match) drawMatch(ctx, G.match, t);
      const a = drawPause(ctx, G, input);
      if (a === 'resume') G.screen = 'match';
      else if (a === 'restart') { startMatch(G.homeId, G.awayId); }
      else if (a === 'mute') { G.muted = !G.muted; setMuted(G.muted); }
      else if (a === 'quit') { G.match = null; G.screen = 'title'; }
      break;
    }
    case 'half': {
      if (G.match) drawMatch(ctx, G.match, t);
      const a = drawHalf(ctx, G, input);
      if (a === 'second-half') {
        // Swap ends for the second half.
        const m = G.match;
        m.half = 2; m.state = 'setpiece'; m.stateT = 0;
        resetPositions(m, 1);
        setBanner(m, 'SECOND HALF', '', 1.4);
        sfx.whistle(1);
        G.screen = 'match';
      }
      break;
    }
    case 'full': {
      if (G.match) drawMatch(ctx, G.match, t);
      const a = drawFull(ctx, G, input);
      if (a === 'rematch') startMatch(G.homeId, G.awayId);
      else if (a === 'advance') {
        if (G.pendingCup && G.pendingCup.draw) {
          // Drawn cup tie: settle it with a penalty shootout.
          G.pens = createPens(G.match.home.id, G.match.away.id, G.difficulty);
          G.screen = 'pens';
        } else G.screen = G.mode === 'cup' ? 'bracket' : 'table';
      }
      else if (a === 'menu') { G.match = null; G.screen = 'title'; }
      break;
    }
    case 'bracket': {
      const a = drawBracket(ctx, G, input);
      if (a === 'play-cup-tie') startCupTie();
      else if (a === 'menu') { G.cup = null; G.screen = 'title'; }
      break;
    }
    case 'table': {
      const a = drawTable(ctx, G, input);
      if (a === 'play-league-fixture') startLeagueFixture();
      else if (a === 'menu') { G.league = null; G.screen = 'title'; }
      break;
    }
    case 'pens': {
      if (G.pens) {
        const a = drawPens(ctx, G.pens, input, t);
        if (a === 'menu') {
          const wasCup = !!(G.pendingCup && G.pendingCup.draw);
          if (wasCup && G.pens.over) resolveCupPens();
          else if (!wasCup) G.pens = null;
          G.screen = wasCup ? 'bracket' : 'title';
        }
      }
      break;
    }
    default:
      break;
  }
  // Screen-reader status line.
  if (G.match && (G.screen === 'match' || G.screen === 'full' || G.screen === 'half')) {
    const m = G.match;
    statusEl.textContent = `${m.home.name} ${m.score[0]}, ${m.away.name} ${m.score[1]}. ${m.state}.`;
  }
}

// ---- boot ---------------------------------------------------------------------

const shot = params.get('shot');
if (shot) {
  G.shotScene = shot;
  applyShot(G, shot, parseInt(params.get('seed') || '7', 10));
} else {
  G.screen = 'title';
}

canvas.width = 1280;
canvas.height = 720;
ensureAudio();
setCrowd(0.3);
requestAnimationFrame(frame);
