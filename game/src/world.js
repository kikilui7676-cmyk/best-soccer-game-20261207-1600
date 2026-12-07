// Ember Cup Soccer — match simulation: players, ball physics, set pieces,
// goals, clock, fouls, stamina, stats, crowd excitement and confetti.
import { PITCH, TEAMS, FORMATIONS, COMMENTARY, CHANTS, clamp, lerp, dist, pick, mulberry32 } from './data.js';
import { sfx, setCrowd } from './audio.js';

export const PX = 140; // pitch left edge on the 1280x720 canvas
export const PY = 60;  // pitch top edge
export const PW = PITCH.w, PH = PITCH.h;
export const CX = PX + PW / 2, CY = PY + PH / 2;
const PLAYER_R = 13, BALL_R = 7, GOAL_Z = 44;
const GRAV = 980;

let uid = 1;

function makeSquad(teamDef, rng, side) {
  // side 0 = home (attacks right), 1 = away (attacks left).
  const form = FORMATIONS[teamDef.formation || '2-3-1'];
  const used = new Set();
  const squad = form.map(([role, fx, fy], i) => {
    let surname = pick(rng, SURNAMES);
    let guard = 0;
    while (used.has(surname) && guard++ < 40) surname = pick(rng, SURNAMES);
    used.add(surname);
    const base = role === 'GK' ? 62 : role === 'DF' ? 74 : role === 'MF' ? 80 : 86;
    const jitter = () => (rng() - 0.5) * 10;
    return {
      id: uid++, team: side, name: surname, num: i === 0 ? 1 : i + 1,
      role, x: 0, y: 0, vx: 0, vy: 0,
      hx: fx * PW, hy: fy * PH,
      speed: clamp(teamDef.spd + jitter(), 55, 98),
      shot: clamp(teamDef.atk + (role === 'FW' ? 6 : role === 'GK' ? -30 : 0) + jitter(), 30, 99),
      pass: clamp(72 + teamDef.atk * 0.15 + jitter(), 45, 98),
      stamina: 100, face: side === 0 ? 0 : Math.PI, hasBall: false,
      tackleCd: 0, stumble: 0, diveVx: 0, diveVy: 0, diving: 0,
      runX: 0, runY: 0, // AI target
    };
  });
  return squad;
}

// Name pool lives in data.js.
import { SURNAMES } from './data.js';

export function buildTeam(defId, formation) {
  const def = TEAMS.find((t) => t.id === defId) || TEAMS[0];
  return { ...def, formation: formation || '2-3-1' };
}

export function createMatch(homeDef, awayDef, opts = {}) {
  const rng = mulberry32(opts.seed ?? ((Math.random() * 1e9) | 0));
  const home = buildTeam(homeDef.id, homeDef.formation);
  const away = buildTeam(awayDef.id, awayDef.formation);
  const players = [
    ...makeSquad(home, rng, 0),
    ...makeSquad(away, rng, 1),
  ];
  const halfLen = (opts.lengthSeconds ?? 240) / 2;
  const m = {
    home, away, players, rng,
    mode: opts.mode ?? 'quick', difficulty: opts.difficulty ?? 'pro',
    halfLen, clock: 0, half: 1, state: 'setpiece', stateT: 0,
    score: [0, 0], ball: { x: CX, y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 0, target: null },
    kickoffTeam: 0, controlled: null, stats: freshStats(), events: [], feed: [],
    crowd: 0.3, crowdTarget: 0.3, shake: 0, banner: null, confetti: [],
    possTime: [0, 0], shots: [0, 0], onTarget: [0, 0], passes: [0, 0], passesOk: [0, 0],
    tackles: [0, 0], corners: [0, 0], fouls: [0, 0], goalscorers: [[], []],
    chant: '', chantT: 0, lastStaminaWarn: -1, pens: null, over: false,
    shotCharge: 0, charging: false, passFlash: 0, goalFlash: 0,
    winner: null, motm: null, training: opts.mode === 'training',
  };
  resetPositions(m, 0);
  m.controlled = nearestOutfield(m, 0, m.ball.x, m.ball.y);
  pushFeed(m, 'kickoff', home);
  return m;
}

function freshStats() {
  return { shots: [0, 0], onTarget: [0, 0], passes: [0, 0], passesOk: [0, 0], tackles: [0, 0], corners: [0, 0], fouls: [0, 0], poss: [50, 50] };
}

export function resetPositions(m, kickoffTeam) {
  for (const p of m.players) {
    const flip = p.team === 0 ? 1 : -1;
    const hx = p.team === 0 ? p.hx : PW - p.hx;
    const hy = p.hy;
    p.x = PX + hx; p.y = PY + hy; p.vx = 0; p.vy = 0;
    p.face = flip > 0 ? 0 : Math.PI; p.stumble = 0; p.diving = 0; p.hasBall = false;
  }
  const b = m.ball;
  b.x = CX; b.y = CY; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.target = null;
  const fw = m.players.find((p) => p.team === kickoffTeam && p.role === 'FW') ||
    m.players.find((p) => p.team === kickoffTeam && p.role === 'MF');
  fw.x = CX + (kickoffTeam === 0 ? -22 : 22); fw.y = CY;
  b.owner = fw; fw.hasBall = true; b.lastTouch = kickoffTeam;
  m.kickoffTeam = kickoffTeam;
  // The human always controls team 0, even when the other side kicks off.
  m.controlled = nearestOutfield(m, 0, b.x, b.y);
}

export function nearestOutfield(m, team, x, y, exclude) {
  let best = null, bd = 1e9;
  for (const p of m.players) {
    if (p.team !== team || p.role === 'GK' || p === exclude) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = p; }
  }
  return best || m.players.find((p) => p.team === team && p.role !== 'GK');
}

export function nearestPlayer(m, x, y, team) {
  let best = null, bd = 1e9;
  for (const p of m.players) {
    if (team !== undefined && p.team !== team) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

export function minuteOf(m) {
  return Math.max(1, Math.floor((m.clock / (m.halfLen * 2)) * 90));
}

export function pushFeed(m, kind, who, extra) {
  const line = pick(m.rng, COMMENTARY[kind] || ['']);
  const text = line
    .replace('{p}', who && who.name ? who.name : '')
    .replace('{t}', who && who.name ? who.name : (who && who.short ? who.short : ''))
    .replace('{m}', String(minuteOf(m)));
  m.feed.unshift({ min: minuteOf(m), text, kind });
  if (m.feed.length > 5) m.feed.pop();
}

export function setBanner(m, text, sub, dur = 1.6) {
  m.banner = { text, sub: sub || '', t: 0, dur };
}

function spawnConfetti(m, x, y, n = 140) {
  const cols = ['#ffd23f', '#e8442e', '#2e7fe8', '#ffffff', '#1fae6b', '#ff7a1a'];
  for (let i = 0; i < n; i++) {
    m.confetti.push({
      x, y, vx: (m.rng() - 0.5) * 420, vy: -m.rng() * 380 - 60,
      col: cols[i % cols.length], life: 1.6 + m.rng(), size: 3 + m.rng() * 5, rot: m.rng() * 6.28, vr: (m.rng() - 0.5) * 9,
    });
  }
}

// ---- actions ---------------------------------------------------------------

export function doPass(m, p, dirX, dirY, power = 1) {
  if (!p || !p.hasBall) return false;
  const mates = m.players.filter((q) => q.team === p.team && q !== p && q.role !== 'GK');
  let best = null, bestScore = -1e9;
  for (const q of mates) {
    const dx = q.x - p.x, dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx * dirX + dy * dirY) / d;
    const score = align * 2.2 - d / 420 + (q.role === 'FW' ? 0.25 : 0);
    if (score > bestScore) { bestScore = score; best = q; }
  }
  if (!best) return false;
  const lead = 0.28;
  const tx = best.x + best.vx * lead, ty = best.y + best.vy * lead;
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const err = (1 - p.pass / 120) * 26;
  const ang = Math.atan2(dy, dx) + (m.rng() - 0.5) * (err / Math.max(d, 60));
  const speed = clamp(430 + d * 0.75, 430, 780) * power;
  releaseBall(m, p);
  m.ball.vx = Math.cos(ang) * speed; m.ball.vy = Math.sin(ang) * speed;
  m.ball.target = best; m.ball.lastTouch = p.team;
  m.ball.wasPass = true; m.ball.passFrom = p;
  m.stats.passes[p.team]++; m.passes[p.team]++;
  sfx.pass();
  m.passFlash = 0.25;
  return true;
}

export function doThroughBall(m, p) {
  if (!p || !p.hasBall) return false;
  const fwd = p.team === 0 ? 1 : -1;
  const dirX = fwd, dirY = (m.rng() - 0.5) * 0.7;
  const runners = m.players.filter((q) => q.team === p.team && q.role === 'FW');
  const target = runners[0];
  const tx = clamp(p.x + fwd * 260, PX + 40, PX + PW - 40);
  const ty = clamp((target ? target.y : p.y) + (m.rng() - 0.5) * 120, PY + 30, PY + PH - 30);
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
  releaseBall(m, p);
  m.ball.vx = (dx / d) * 720; m.ball.vy = (dy / d) * 720;
  m.ball.target = target || null; m.ball.lastTouch = p.team;
  m.ball.wasPass = true; m.ball.passFrom = p;
  m.stats.passes[p.team]++; m.passes[p.team]++;
  sfx.pass();
  pushFeed(m, 'counter', m.players.find((q) => q.team === p.team));
  return true;
}

export function doShoot(m, p, power, aimY) {
  if (!p || !p.hasBall) return false;
  const fwd = p.team === 0 ? 1 : -1;
  const gx = fwd > 0 ? PX + PW : PX;
  const gy = clamp(aimY ?? CY + (m.rng() - 0.5) * 60, CY - 52, CY + 52);
  const dx = gx - p.x, dy = gy - p.y, d = Math.hypot(dx, dy) || 1;
  const speed = 640 + power * 520 + p.shot * 1.1;
  const spread = (1 - p.shot / 130) * 0.05;
  const ang = Math.atan2(dy, dx) + (m.rng() - 0.5) * spread * 2;
  releaseBall(m, p);
  m.ball.vx = Math.cos(ang) * speed; m.ball.vy = Math.sin(ang) * speed;
  m.ball.vz = 120 + power * 300; // rising shot; drops back under the bar
  m.ball.lastTouch = p.team;
  m.stats.shots[p.team]++; m.shots[p.team]++;
  m.ball.shotBy = p;
  sfx.kick(power);
  // GK reads the shot and dives.
  const gk = m.players.find((q) => q.team !== p.team && q.role === 'GK');
  if (gk) gkDive(m, gk, gy);
  return true;
}

function gkDive(m, gk, shotY) {
  const diff = m.difficulty === 'legend' ? 0.92 : m.difficulty === 'pro' ? 0.75 : 0.55;
  const teamDef = gk.team === 0 ? m.home : m.away;
  const shooter = m.ball.shotBy;
  // Point-blank shots give the keeper almost no time to read them.
  const dShot = shooter ? dist(shooter.x, shooter.y, gk.x, gk.y) : 300;
  const skill = clamp(diff * (0.7 + teamDef.def / 300), 0.4, 0.98) * clamp(dShot / 380, 0.3, 1);
  if (m.rng() > skill) { gk.diveVy = 0; return; } // beaten — wrong read
  const dir = Math.sign(shotY - gk.y) || 1;
  gk.diving = 0.55;
  gk.diveVy = dir * (260 + m.rng() * 140);
  gk.diveVx = (gk.team === 0 ? -1 : 1) * 60;
}

export function doSlideTackle(m, p) {
  if (!p || p.tackleCd > 0 || p.stumble > 0) return false;
  p.tackleCd = 1.3; p.stamina = Math.max(0, p.stamina - 9);
  const burst = 420;
  p.vx += Math.cos(p.face) * burst; p.vy += Math.sin(p.face) * burst;
  p.sliding = 0.32;
  const carrier = m.ball.owner;
  if (carrier && carrier.team !== p.team && dist(p.x, p.y, carrier.x, carrier.y) < 46) {
    // Won the ball.
    releaseBall(m, carrier);
    m.ball.vx = Math.cos(p.face) * 260; m.ball.vy = Math.sin(p.face) * 260;
    m.ball.lastTouch = p.team;
    m.stats.tackles[p.team]++; m.tackles[p.team]++;
    pushFeed(m, 'tackle', p);
    sfx.bounce();
    return true;
  }
  if (carrier && carrier.team !== p.team && dist(p.x, p.y, carrier.x, carrier.y) < 30 && m.rng() < 0.4) {
    // Clumsy challenge: foul, free kick for the other side.
    m.stats.fouls[p.team]++; m.fouls[p.team]++;
    pushFeed(m, 'foul', p);
    sfx.whistle(1);
    awardFreeKick(m, carrier.team, carrier.x, carrier.y);
    return true;
  }
  return false;
}

export function releaseBall(m, p) {
  if (p) p.hasBall = false;
  m.ball.owner = null;
}

function trapBall(m, p) {
  const b = m.ball;
  b.owner = p; p.hasBall = true; b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0; b.target = null;
  b.lastTouch = p.team;
  // Control follows the ball on the user's team (except the keeper).
  if (p.team === 0 && p.role !== 'GK') m.controlled = p;
  if (b.shotBy && b.shotBy.team !== p.team) {
    // A save or a block.
    if (p.role === 'GK') {
      m.stats.onTarget[b.shotBy.team]++; m.onTarget[b.shotBy.team]++;
      pushFeed(m, 'save', b.shotBy);
      sfx.save();
      // Keeper distributes upfield after a beat.
      p.distributeT = 0.9;
    }
  } else if (b.wasPass && b.passFrom && b.passFrom.team === p.team) {
    m.stats.passesOk[p.team]++; m.passesOk[p.team]++;
  }
  b.wasPass = false; b.passFrom = null; b.shotBy = null;
}

// ---- set pieces ------------------------------------------------------------

function awardFreeKick(m, team, x, y) {
  const b = m.ball;
  b.x = clamp(x, PX + 60, PX + PW - 60); b.y = clamp(y, PY + 40, PY + PH - 40);
  b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.target = null;
  const taker = nearestOutfield(m, team, b.x, b.y);
  taker.x = b.x - (team === 0 ? 18 : -18); taker.y = b.y;
  b.owner = taker; taker.hasBall = true; b.lastTouch = team;
  m.state = 'setpiece'; m.stateT = 0;
  setBanner(m, 'FREE KICK', team === 0 ? m.home.name : m.away.name, 1.4);
  m.controlled = taker.team === 0 ? taker : nearestOutfield(m, 0, b.x, b.y);
}

function awardThrowIn(m, team, x, y) {
  const b = m.ball;
  b.x = clamp(x, PX + 30, PX + PW - 30);
  b.y = y <= CY ? PY + 10 : PY + PH - 10;
  b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.target = null;
  const taker = nearestOutfield(m, team, b.x, b.y);
  taker.x = b.x; taker.y = b.y;
  b.owner = taker; taker.hasBall = true; b.lastTouch = team;
  m.state = 'setpiece'; m.stateT = 0;
  setBanner(m, 'THROW-IN', team === 0 ? m.home.name : m.away.name, 1.2);
  pushFeed(m, 'throwin', team === 0 ? m.home : m.away);
  m.controlled = taker.team === 0 ? taker : nearestOutfield(m, 0, b.x, b.y);
}

function awardCorner(m, team, side) {
  const b = m.ball;
  const gx = team === 0 ? PX + PW - 14 : PX + 14;
  b.x = gx; b.y = side < 0 ? PY + 14 : PY + PH - 14;
  b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.target = null;
  const taker = nearestOutfield(m, team, b.x, b.y);
  taker.x = b.x - (team === 0 ? 26 : -26); taker.y = b.y;
  b.owner = taker; taker.hasBall = true; b.lastTouch = team;
  m.stats.corners[team]++; m.corners[team]++;
  // Attackers crowd the box.
  for (const q of m.players) {
    if (q.team === team && q.role !== 'GK' && q !== taker) {
      q.x = clamp(gx + (team === 0 ? -1 : 1) * (60 + m.rng() * 150), PX + 30, PX + PW - 30);
      q.y = clamp(CY + (m.rng() - 0.5) * 220, PY + 40, PY + PH - 40);
    }
  }
  m.state = 'setpiece'; m.stateT = 0;
  setBanner(m, 'CORNER', team === 0 ? m.home.name : m.away.name, 1.4);
  pushFeed(m, 'corner', team === 0 ? m.home : m.away);
  m.controlled = taker.team === 0 ? taker : nearestOutfield(m, 0, b.x, b.y);
}

function awardGoalKick(m, team) {
  const b = m.ball;
  b.x = team === 0 ? PX + 70 : PX + PW - 70; b.y = CY;
  b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.target = null;
  const gk = m.players.find((q) => q.team === team && q.role === 'GK');
  gk.x = b.x; gk.y = b.y;
  b.owner = gk; gk.hasBall = true; b.lastTouch = team;
  gk.distributeT = 1.0;
  m.state = 'setpiece'; m.stateT = 0;
  setBanner(m, 'GOAL KICK', team === 0 ? m.home.name : m.away.name, 1.2);
  pushFeed(m, 'goalkick', team === 0 ? m.home : m.away);
  m.controlled = nearestOutfield(m, 0, b.x, b.y);
}

// ---- goals -----------------------------------------------------------------

function scoreGoal(m, team) {
  const scorer = m.ball.shotBy;
  m.score[team]++;
  m.state = 'goal'; m.stateT = 0;
  m.goalFlash = 1; m.shake = 12;
  m.crowdTarget = 1;
  if (scorer) m.goalscorers[team].push(scorer.name);
  else {
    // A pass, through ball, poke or deflection that found the net still
    // counts as a shot on target for the scoring side.
    m.stats.shots[team]++; m.shots[team]++;
    m.stats.onTarget[team]++; m.onTarget[team]++;
    m.goalscorers[team].push('Own goal');
  }
  pushFeed(m, 'goal', scorer || (team === 0 ? m.home : m.away));
  setBanner(m, 'GOAL!', `${scorer ? scorer.name : ''} · ${m.score[0]} - ${m.score[1]}`, 2.2);
  spawnConfetti(m, team === 0 ? PX + PW - 40 : PX + 40, CY);
  sfx.goalHorn(); sfx.cheer(true);
  m.chant = pick(m.rng, CHANTS); m.chantT = 3;
  m.ball.shotBy = null;
}

// ---- main step -------------------------------------------------------------

export function stepMatch(m, dt, input) {
  m.stateT += dt;
  if (m.banner) { m.banner.t += dt; if (m.banner.t > m.banner.dur) m.banner = null; }
  m.shake = Math.max(0, m.shake - dt * 22);
  m.goalFlash = Math.max(0, m.goalFlash - dt * 0.7);
  m.passFlash = Math.max(0, m.passFlash - dt * 2);
  m.crowd = lerp(m.crowd, m.crowdTarget, dt * 1.5);
  m.crowdTarget = Math.max(0.22, m.crowdTarget - dt * 0.06);
  if (m.chantT > 0) m.chantT -= dt;
  updateConfetti(m, dt);

  if (m.state === 'goal') {
    if (m.stateT > 2.4) {
      // Kick off to the team that conceded.
      resetPositions(m, m.lastConceded ?? 0);
      m.state = 'setpiece'; m.stateT = 0;
      setBanner(m, 'KICK-OFF', '', 1.2);
    }
    stepBallLoose(m, dt);
    return;
  }
  if (m.state === 'setpiece') {
    if (m.stateT > 1.0) { m.state = 'play'; m.stateT = 0; }
    stepPlayersIdle(m, dt);
    return;
  }
  if (m.state !== 'play') return;

  if (!m.training) {
    m.clock += dt;
    if (m.clock >= m.halfLen && m.half === 1) {
      m.half = 2; m.state = 'half'; m.stateT = 0;
      pushFeed(m, 'half', m.home);
      sfx.whistle(1);
      return;
    }
    if (m.clock >= m.halfLen * 2) {
      endMatch(m);
      return;
    }
  }

  // Possession clock.
  if (m.ball.owner) m.possTime[m.ball.owner.team] += dt;

  stepControlled(m, dt, input);
  stepAIPlayers(m, dt);
  stepBall(m, dt);
  stepCollisions(m, dt);
  stepPressSteals(m, dt);
  stepStamina(m, dt);
  setCrowd(m.crowd);
}

function endMatch(m) {
  m.state = 'full'; m.stateT = 0; m.over = true;
  const total = m.possTime[0] + m.possTime[1] || 1;
  m.stats.poss = [Math.round((m.possTime[0] / total) * 100), Math.round((m.possTime[1] / total) * 100)];
  m.winner = m.score[0] === m.score[1] ? null : m.score[0] > m.score[1] ? 0 : 1;
  // Man of the match: most goals, then highest shot rating.
  let best = null, bestScore = -1;
  for (const p of m.players) {
    const g = m.goalscorers[p.team].filter((n) => n === p.name).length;
    const sc = g * 5 + p.shot * 0.01 + (p.role === 'FW' ? 0.5 : 0);
    if (sc > bestScore) { bestScore = sc; best = p; }
  }
  m.motm = best;
  pushFeed(m, 'full', m.home);
  sfx.whistle(3);
  setCrowd(0.4);
}

function updateConfetti(m, dt) {
  for (const c of m.confetti) {
    c.vy += 500 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt; c.life -= dt;
  }
  m.confetti = m.confetti.filter((c) => c.life > 0 && c.y < 760);
}

function stepPlayersIdle(m, dt) {
  for (const p of m.players) {
    p.vx *= Math.exp(-6 * dt); p.vy *= Math.exp(-6 * dt);
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  const b = m.ball;
  if (b.owner) { b.x = b.owner.x + Math.cos(b.owner.face) * 16; b.y = b.owner.y + Math.sin(b.owner.face) * 16; }
}

function stepControlled(m, dt, input) {
  // Defensive guard: the human always controls team 0.
  if (m.controlled && m.controlled.team !== 0) {
    m.controlled = nearestOutfield(m, 0, m.ball.x, m.ball.y);
  }
  const p = m.controlled;
  if (!p || !p.hasBall && m.ball.owner !== p) {
    // Switch control to the outfield player nearest the ball when defending.
    if (!m.ball.owner || m.ball.owner.team !== p.team) {
      const n = nearestOutfield(m, p.team, m.ball.x, m.ball.y);
      if (n && n !== p) m.controlled = n;
    }
  }
  const c = m.controlled;
  if (!c) return;
  let mx = 0, my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const mag = Math.hypot(mx, my) || 1;
  mx /= mag; my /= mag;
  const sprint = input.sprint && c.stamina > 4 && (mx || my);
  const sp = (c.speed * 2.55) * (sprint ? 1.34 : 1) * (c.hasBall ? 0.93 : 1) * (c.stamina < 25 ? 0.86 : 1);
  if (mx || my) c.face = Math.atan2(my, mx);
  c.vx = lerp(c.vx, mx * sp, 1 - Math.exp(-14 * dt));
  c.vy = lerp(c.vy, my * sp, 1 - Math.exp(-14 * dt));
  if (sprint) c.stamina = Math.max(0, c.stamina - 15 * dt);
  if (c.sliding > 0) c.sliding -= dt;
  movePlayer(m, c, dt);

  // Actions (edge-triggered by main loop via input flags).
  if (input.passPressed) {
    const dir = input.mouseActive ? { x: input.mouseX - c.x, y: input.mouseY - c.y } : { x: Math.cos(c.face), y: Math.sin(c.face) };
    const dl = Math.hypot(dir.x, dir.y) || 1;
    doPass(m, c, dir.x / dl, dir.y / dl);
    input.passPressed = false;
  }
  if (input.throughPressed) { doThroughBall(m, c); input.throughPressed = false; }
  if (input.tacklePressed) { doSlideTackle(m, c); input.tacklePressed = false; }
  if (input.shootReleased) {
    const aimY = input.mouseActive ? input.mouseY : undefined;
    doShoot(m, c, clamp(input.shootPower, 0.25, 1), aimY);
    input.shootReleased = false; input.shootPower = 0;
  }
}

function movePlayer(m, p, dt) {
  p.x = clamp(p.x + p.vx * dt, PX + 12, PX + PW - 12);
  p.y = clamp(p.y + p.vy * dt, PY + 12, PY + PH - 12);
  if (p.stumble > 0) p.stumble -= dt;
  if (p.tackleCd > 0) p.tackleCd -= dt;
}

function stepStamina(m, dt) {
  for (const p of m.players) {
    if (!p.sprinting) p.stamina = Math.min(100, p.stamina + 6.5 * dt);
    if (p.stamina < 25 && m.clock - m.lastStaminaWarn > 25) {
      m.lastStaminaWarn = m.clock;
      pushFeed(m, 'stamina', p);
    }
  }
}

// AI lives in ai.js; imported dynamically to avoid a cycle at module load.
import { updateAI } from './ai.js';
function stepAIPlayers(m, dt) { updateAI(m, dt); }

function stepBall(m, dt) {
  const b = m.ball;
  if (b.owner) {
    const o = b.owner;
    b.x = o.x + Math.cos(o.face) * 16;
    b.y = o.y + Math.sin(o.face) * 16;
    b.z = 0;
    if (o.distributeT !== undefined && o.distributeT > 0) {
      o.distributeT -= dt;
      if (o.distributeT <= 0) {
        const mates = m.players.filter((q) => q.team === o.team && q !== o);
        const t = mates[Math.floor(m.rng() * mates.length)];
        if (t) {
          const dx = t.x - b.x, dy = t.y - b.y, d = Math.hypot(dx, dy) || 1;
          releaseBall(m, o);
          b.vx = (dx / d) * 560; b.vy = (dy / d) * 560; b.target = t; b.wasPass = true; b.passFrom = o;
        }
        o.distributeT = 0;
      }
    }
    return;
  }
  // Loose ball physics.
  b.vx *= Math.exp(-0.9 * dt); b.vy *= Math.exp(-0.9 * dt);
  b.x += b.vx * dt; b.y += b.vy * dt;
  if (b.z > 0 || b.vz !== 0) {
    b.vz -= GRAV * dt; b.z += b.vz * dt;
    if (b.z <= 0) { b.z = 0; if (Math.abs(b.vz) > 160) sfx.bounce(); b.vz = -b.vz * 0.32; if (Math.abs(b.vz) < 60) b.vz = 0; }
  }
  stepBallLoose(m, dt);
  checkBallOut(m);
}

function stepBallLoose(m, dt) {
  const b = m.ball;
  // Trapping: nearest player close to a slow ball takes it.
  const speed = Math.hypot(b.vx, b.vy);
  if (b.z < 26) {
    let best = null, bd = 1e9;
    for (const p of m.players) {
      if (p.stumble > 0) continue;
      const d = dist(p.x, p.y, b.x, b.y);
      const reach = p.role === 'GK' ? 26 : 19;
      if (d < reach && (speed < 300 || p.role === 'GK' || (b.target === p))) {
        if (d < bd) { bd = d; best = p; }
      }
    }
    if (best) {
      // A fast ball can still beat a defender: interception chance by pass stat.
      if (speed > 420 && best.role !== 'GK' && m.rng() < 0.35) {
        // Ball deflects off the player.
        b.vx *= -0.25; b.vy *= -0.25; b.x += b.vx * dt * 2;
      } else {
        trapBall(m, best);
      }
    }
  }
  // Receiver runs onto a pass target.
  if (b.target && !b.owner) {
    const t = b.target;
    const d = dist(t.x, t.y, b.x, b.y);
    if (d < 22 && speed < 420) trapBall(m, t);
  }
}

function checkBallOut(m) {
  const b = m.ball;
  const inMouth = Math.abs(b.y - CY) < PITCH.goalHalf;
  // Goal?
  if (b.x <= PX && b.z < GOAL_Z) {
    if (inMouth) { m.lastConceded = 0; scoreGoal(m, 1); return; }
    if (Math.abs(b.y - CY) < PITCH.goalHalf + 9) {
      // Off the post.
      b.x = PX + 4; b.vx = Math.abs(b.vx) * 0.55; sfx.post();
      pushFeed(m, 'post', b.shotBy || m.players[0]);
      m.crowdTarget = 0.75; b.shotBy = null; return;
    }
    // Behind: corner if a defender touched it last, else goal kick.
    if (b.lastTouch === 0) awardCorner(m, 1, Math.sign(b.y - CY)); else awardGoalKick(m, 0);
    return;
  }
  if (b.x >= PX + PW && b.z < GOAL_Z) {
    if (inMouth) { m.lastConceded = 1; scoreGoal(m, 0); return; }
    if (Math.abs(b.y - CY) < PITCH.goalHalf + 9) {
      b.x = PX + PW - 4; b.vx = -Math.abs(b.vx) * 0.55; sfx.post();
      pushFeed(m, 'post', b.shotBy || m.players[0]);
      m.crowdTarget = 0.75; b.shotBy = null; return;
    }
    if (b.lastTouch === 1) awardCorner(m, 0, Math.sign(b.y - CY)); else awardGoalKick(m, 1);
    return;
  }
  // Over the goal line but high (z >= GOAL_Z): let it fly, treat as out when it lands past.
  if ((b.x <= PX - 4 || b.x >= PX + PW + 4) && b.z >= GOAL_Z) {
    // Wide / over the bar — goal kick to the defending side.
    const team = b.x <= PX ? 0 : 1;
    const shooter = b.shotBy;
    if (shooter) { pushFeed(m, 'wide', shooter); sfx.groan(); m.crowdTarget = 0.35; b.shotBy = null; }
    awardGoalKick(m, team);
    return;
  }
  // Touchline.
  if (b.y <= PY || b.y >= PY + PH) {
    const team = b.lastTouch === 0 ? 1 : 0;
    awardThrowIn(m, team, b.x, b.y);
    return;
  }
  // Keep the ball inside the arena while airborne over the line.
  b.x = clamp(b.x, PX - 30, PX + PW + 30);
  b.y = clamp(b.y, PY - 30, PY + PH + 30);
}

function stepPressSteals(m, dt) {
  // Pressing wins the ball: a defender glued to the carrier pokes it loose.
  // This is what stops a match stalling when the carrier just stands still.
  const b = m.ball;
  const carrier = b.owner;
  if (!carrier) return;
  for (const p of m.players) {
    if (p.team === carrier.team || p.role === 'GK') continue;
    // Steal range must exceed the player-separation distance (26px),
    // or a presser could never get close enough to poke the ball.
    const d = dist(p.x, p.y, carrier.x, carrier.y);
    if (d < 36) {
      p.pressT = (p.pressT || 0) + dt;
      const still = Math.hypot(carrier.vx, carrier.vy) < 40;
      const need = still ? 0.45 : 0.9;
      if (p.pressT > need) {
        p.pressT = 0;
        if (m.rng() < 0.6) {
          releaseBall(m, carrier);
          const ang = Math.atan2(carrier.y - p.y, carrier.x - p.x) + (m.rng() - 0.5) * 1.2;
          b.vx = Math.cos(ang) * 300; b.vy = Math.sin(ang) * 300;
          b.lastTouch = p.team;
          carrier.stumble = 0.45;
          m.stats.tackles[p.team]++; m.tackles[p.team]++;
          if (m.rng() < 0.5) pushFeed(m, 'tackle', p);
        } else {
          p.pressT = 0.2; // failed poke, brief reset
        }
      }
    } else {
      p.pressT = 0;
    }
  }
}

function stepCollisions(m, dt) {
  const ps = m.players;
  // Player vs player soft separation.
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], c = ps[j];
      const dx = c.x - a.x, dy = c.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < PLAYER_R * 2) {
        const push = (PLAYER_R * 2 - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        c.x += nx * push; c.y += ny * push;
      }
    }
  }
  // Ball vs goal posts (the two posts on each goal line).
  const b = m.ball;
  if (!b.owner && b.z < GOAL_Z) {
    for (const gx of [PX, PX + PW]) {
      for (const gy of [CY - PITCH.goalHalf, CY + PITCH.goalHalf]) {
        const d = dist(b.x, b.y, gx, gy);
        if (d < BALL_R + 4) {
          const nx = (b.x - gx) / (d || 1), ny = (b.y - gy) / (d || 1);
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; b.vx *= 0.6; b.vy *= 0.6; sfx.post(); }
          b.x = gx + nx * (BALL_R + 5); b.y = gy + ny * (BALL_R + 5);
        }
      }
    }
  }
}

// ---- penalty shootout ------------------------------------------------------

export function createShootout(homeDef, awayDef, opts = {}) {
  const rng = mulberry32(opts.seed ?? ((Math.random() * 1e9) | 0));
  const s = {
    home: buildTeam(homeDef.id, homeDef.formation), away: buildTeam(awayDef.id, awayDef.formation),
    rng, pens: [0, 0], taken: [0, 0], round: 1, kickerTeam: 0,
    state: 'aim', stateT: 0, aimX: 0.5, aimY: 0.35, power: 0, charging: false,
    gkDive: 0, ballX: 0.5, ballY: 0.5, ballFlying: false, scored: null,
    log: [], winner: null, over: false, shooters: [], gkSide: 0,
  };
  return s;
}
