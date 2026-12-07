// Ember Cup Soccer — tournaments: 8-club knockout cup, 6-club league,
// and rating-weighted simulation for the fixtures the player is not in.
import { TEAMS, mulberry32, clamp } from './data.js';

export function simScore(home, away, rng) {
  // Expected goals from attack vs defence, then Poisson-ish sampling.
  const homeXg = clamp(1.15 + (home.atk - away.def) / 55 + 0.25, 0.2, 3.4);
  const awayXg = clamp(1.05 + (away.atk - home.def) / 55, 0.2, 3.0);
  const poisson = (lam) => {
    let l = Math.exp(-lam), k = 0, p = 1;
    do { k++; p *= rng(); } while (p > l && k < 9);
    return k - 1;
  };
  return [poisson(homeXg), poisson(awayXg)];
}

function shuffled(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createCup(userId, seed) {
  const rng = mulberry32(seed ?? ((Math.random() * 1e9) | 0));
  const others = shuffled(TEAMS.filter((t) => t.id !== userId), rng).slice(0, 7);
  const teams = shuffled([TEAMS.find((t) => t.id === userId), ...others], rng);
  const ties = [];
  for (let i = 0; i < 4; i++) ties.push({ home: teams[i * 2], away: teams[i * 2 + 1], score: null, pens: null });
  return { kind: 'cup', rng, userId, round: 'Quarter-final', roundIdx: 0, ties, champion: null, out: false };
}

export function cupUserTie(cup) {
  return cup.ties.find((t) => t.score === null && (t.home.id === cup.userId || t.away.id === cup.userId));
}

export function cupRecord(cup, homeScore, awayScore) {
  // Called after the user's tie finishes (draws go to penalties: winner decided here).
  const tie = cup.ties.find((t) => t.score === null && (t.home.id === cup.userId || t.away.id === cup.userId));
  if (!tie) return;
  let hs = homeScore, as = awayScore;
  if (hs === as) {
    // Penalty shootout for a drawn cup tie: weighted coin flip.
    const homeWin = cup.rng() < 0.5 + (tie.home.atk - tie.away.atk) / 200;
    tie.pens = homeWin ? '4-3' : '3-4';
    if (homeWin) hs++; else as++;
  }
  cupRecordTie(cup, tie, hs, as);
}

export function cupRecordTie(cup, tie, hs, as) {
  tie.score = [hs, as];
  // Simulate the other ties of this round.
  for (const t of cup.ties) {
    if (!t.score) {
      let [a, b] = simScore(t.home, t.away, cup.rng);
      if (a === b) { if (cup.rng() < 0.5) a++; else b++; t.pens = a > b ? '5-4' : '4-5'; }
      t.score = [a, b];
    }
  }
  const winners = cup.ties.map((t) => (t.score[0] > t.score[1] ? t.home : t.away));
  const userTeam = winners.find((w) => w.id === cup.userId);
  if (!userTeam) { cup.out = true; return; }
  if (cup.roundIdx === 2) { cup.champion = userTeam; return; }
  const next = [];
  for (let i = 0; i < 2; i++) next.push({ home: winners[i * 2], away: winners[i * 2 + 1], score: null, pens: null });
  cup.ties = next;
  cup.roundIdx++;
  cup.round = cup.roundIdx === 1 ? 'Semi-final' : 'The Final';
}

export function createLeague(userId, seed) {
  const rng = mulberry32(seed ?? ((Math.random() * 1e9) | 0));
  const others = shuffled(TEAMS.filter((t) => t.id !== userId), rng).slice(0, 5);
  const teams = [TEAMS.find((t) => t.id === userId), ...others];
  // Round-robin fixtures (circle method), 5 rounds, user plays once per round.
  const rounds = [];
  const n = teams.length;
  const arr = [...teams];
  for (let r = 0; r < n - 1; r++) {
    const fixtures = [];
    for (let i = 0; i < n / 2; i++) {
      fixtures.push({ home: arr[i], away: arr[n - 1 - i], score: null });
    }
    rounds.push(fixtures);
    arr.splice(1, 0, arr.pop());
  }
  const table = {};
  for (const t of teams) table[t.id] = { team: t, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
  return { kind: 'league', rng, userId, teams, rounds, roundIdx: 0, table, champion: null };
}

export function leagueUserFixture(league) {
  return league.rounds[league.roundIdx].find((f) => f.score === null && (f.home.id === league.userId || f.away.id === league.userId));
}

export function leagueRecord(league, homeScore, awayScore) {
  const round = league.rounds[league.roundIdx];
  const fx = round.find((f) => f.score === null && (f.home.id === league.userId || f.away.id === league.userId));
  if (!fx) return;
  fx.score = [homeScore, awayScore];
  for (const f of round) {
    if (!f.score) f.score = simScore(f.home, f.away, league.rng);
    applyTable(league.table, f.home, f.away, f.score[0], f.score[1]);
  }
  league.roundIdx++;
  if (league.roundIdx >= league.rounds.length) {
    const sorted = leagueTable(league);
    league.champion = sorted[0].team;
  }
}

function applyTable(table, home, away, hs, as) {
  const h = table[home.id], a = table[away.id];
  h.p++; a.p++; h.gf += hs; h.ga += as; a.gf += as; a.ga += hs;
  if (hs > as) { h.w++; a.l++; h.pts += 3; }
  else if (hs < as) { a.w++; h.l++; a.pts += 3; }
  else { h.d++; a.d++; h.pts++; a.pts++; }
}

export function leagueTable(league) {
  return Object.values(league.table).sort((x, y) =>
    y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
}
