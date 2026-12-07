// Ember Cup Soccer — deterministic screenshot scenes (?shot=menu|play|goal|end).
// Each scene builds the same state every time for a given seed, so the
// screenshots are real renders of the game's own code, frozen mid-moment.
import { createMatch, setBanner, PX, PY, PW, PH, CX, CY } from './world.js';
import { TEAMS, mulberry32 } from './data.js';

function baseMatch(seed) {
  const m = createMatch(
    { id: 'ember', formation: '2-3-1' },
    { id: 'azure', formation: '3-2-1' },
    { mode: 'quick', difficulty: 'pro', lengthSeconds: 240, seed },
  );
  m.state = 'play';
  return m;
}

function spreadPlayers(m, seed) {
  // A lively mid-match shape: both teams pushed up, ball near the box.
  // Keepers stay on their goal lines.
  const rng = mulberry32(seed);
  const spots = [
    [0.42, 0.30], [0.40, 0.62], [0.55, 0.22], [0.58, 0.50], [0.56, 0.78], [0.72, 0.42], [0.74, 0.66],
  ];
  let si = 0;
  m.players.forEach((p) => {
    if (p.role === 'GK') {
      p.x = p.team === 0 ? PX + 18 : PX + PW - 18;
      p.y = CY + (rng() - 0.5) * 40;
      p.face = p.team === 0 ? 0 : Math.PI;
      p.vx = 0; p.vy = 0;
      return;
    }
    const s = spots[si++ % spots.length];
    const x = PX + (p.team === 0 ? s[0] : 1 - s[0]) * PW;
    const y = PY + (s[1] + (rng() - 0.5) * 0.08) * PH;
    p.x = x; p.y = y;
    p.face = p.team === 0 ? 0 : Math.PI;
    p.vx = 0; p.vy = 0;
  });
}

function squadNames(m, team) {
  const fw = m.players.find((p) => p.team === team && p.role === 'FW');
  const mf = m.players.find((p) => p.team === team && p.role === 'MF');
  const df = m.players.find((p) => p.team === team && p.role === 'DF');
  return { fw: fw ? fw.name : 'Striker', mf: mf ? mf.name : 'Midfielder', df: df ? df.name : 'Defender' };
}

export function applyShot(G, scene, seed) {
  const s = seed || 7;
  if (scene === 'menu') {
    G.screen = 'teams';
    G.mode = 'quick';
    G.selStage = 'home';
    G.homeId = 'ember';
    G.awayId = 'azure';
    return;
  }
  if (scene === 'play') {
    const m = baseMatch(s);
    spreadPlayers(m, s);
    m.clock = 91; // 34th minute
    m.score = [1, 0];
    const names = squadNames(m, 0);
    m.goalscorers[0] = [names.fw];
    m.stats.shots = [6, 3]; m.stats.onTarget = [3, 1];
    m.stats.passes = [84, 61]; m.stats.passesOk = [71, 48];
    m.stats.poss = [58, 42];
    // Ball at the feet of the controlled forward, about to shoot.
    const fw = m.players.find((p) => p.team === 0 && p.role === 'FW');
    fw.x = PX + PW * 0.74; fw.y = CY - 40;
    m.ball.owner = fw; fw.hasBall = true;
    m.ball.x = fw.x + 16; m.ball.y = fw.y;
    m.controlled = fw;
    m.crowd = 0.65; m.crowdTarget = 0.65;
    m.feed.unshift({ min: 31, text: `${names.df} wins it back with a crunching tackle.`, kind: 'tackle' });
    m.feed.unshift({ min: 34, text: 'Ember City break at pace — this could be it!', kind: 'counter' });
    G.match = m;
    G.screen = 'match';
    return;
  }
  if (scene === 'goal') {
    const m = baseMatch(s);
    spreadPlayers(m, s);
    m.clock = 190; // 71st minute
    m.score = [2, 1];
    m.state = 'goal'; m.stateT = 0.4;
    const names0 = squadNames(m, 0);
    const names1 = squadNames(m, 1);
    m.goalscorers[0] = [names0.fw, names0.mf];
    m.goalscorers[1] = [names1.fw];
    m.feed.unshift({ min: 68, text: 'Ember City press high — no time on the ball.', kind: 'press' });
    m.feed.unshift({ min: 71, text: `GOAL! ${names0.fw} finds the net for Ember City!`, kind: 'goal' });
    m.crowd = 1; m.crowdTarget = 1; m.goalFlash = 0.8; m.shake = 6;
    m.chant = 'EM-BER! EM-BER!'; m.chantT = 2.5;
    setBanner(m, 'GOAL!', `${names0.fw} · 2 - 1`, 2.2);
    if (m.banner) m.banner.t = 0.3; // settled scale for the frozen shot
    // Confetti burst over the goal.
    const rng = mulberry32(s + 1);
    const cols = ['#ffd23f', '#e8442e', '#2e7fe8', '#ffffff', '#1fae6b'];
    for (let i = 0; i < 130; i++) {
      m.confetti.push({
        x: PX + PW - 60 + (rng() - 0.5) * 300, y: CY - 100 + (rng() - 0.5) * 200,
        vx: (rng() - 0.5) * 300, vy: -rng() * 200, col: cols[i % cols.length],
        life: 1.8, size: 3 + rng() * 5, rot: rng() * 6.28, vr: (rng() - 0.5) * 8,
      });
    }
    m.ball.x = PX + PW - 30; m.ball.y = CY + 10; m.ball.z = 0;
    m.ball.owner = null;
    G.match = m;
    G.screen = 'match';
    return;
  }
  if (scene === 'end') {
    const m = baseMatch(s);
    m.clock = 240; m.half = 2; m.state = 'full'; m.over = true;
    m.score = [3, 1];
    const names0 = squadNames(m, 0);
    const names1 = squadNames(m, 1);
    m.goalscorers[0] = [names0.fw, names0.mf, names0.fw];
    m.goalscorers[1] = [names1.fw];
    m.feed.unshift({ min: 90, text: 'Full time! What a match at Ember Park.', kind: 'full' });
    m.stats.shots = [14, 7]; m.stats.onTarget = [7, 3];
    m.stats.passes = [212, 168]; m.stats.passesOk = [181, 132];
    m.stats.tackles = [11, 9]; m.stats.corners = [5, 2]; m.stats.fouls = [6, 8];
    m.stats.poss = [57, 43];
    m.motm = m.players.find((p) => p.team === 0 && p.role === 'FW');
    G.match = m;
    G.screen = 'full';
    return;
  }
  // Unknown scene: fall back to the title.
  G.screen = 'title';
}
