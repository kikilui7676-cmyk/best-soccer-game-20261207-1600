// Ember Cup Soccer — screens: title, mode/team/setup pickers, cup bracket,
// league table, pause, half-time, full-time, and the penalty shootout.
import { TEAMS, FORMATION_NAMES, DIFFICULTY, MATCH_LENGTHS, MODES, clamp, mulberry32 } from './data.js';
import { leagueTable } from './tournament.js';
import { roundRect } from './render.js';
import { sfx } from './audio.js';

const W = 1280, H = 720;

function panel(ctx, x, y, w, h, fill = 'rgba(8,22,14,0.94)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1; ctx.stroke();
}

function title(ctx, text, x, y, size, col = '#fff') {
  ctx.fillStyle = col;
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function button(ctx, input, x, y, w, h, label, opts = {}) {
  const hover = input.mouseX >= x && input.mouseX <= x + w && input.mouseY >= y && input.mouseY <= y + h;
  const active = opts.active;
  ctx.fillStyle = active ? '#ffd23f' : hover ? '#2e7fe8' : 'rgba(255,255,255,0.10)';
  roundRect(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = active ? '#ffd23f' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = active ? '#1a1a1a' : '#fff';
  ctx.font = `bold ${opts.size || 15}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  if (hover && input.clicked) {
    input.clicked = false;
    sfx.click();
    return true;
  }
  return false;
}

export function handleClick(input, x, y, w, h) {
  if (!input.clicked) return false;
  if (input.mouseX >= x && input.mouseX <= x + w && input.mouseY >= y && input.mouseY <= y + h) {
    input.clicked = false;
    sfx.click();
    return true;
  }
  return false;
}

// ---- title -----------------------------------------------------------------

export function drawTitle(ctx, G, input, t) {
  ctx.fillStyle = '#0d2818';
  ctx.fillRect(0, 0, W, H);
  // Big ball motif.
  ctx.save();
  ctx.translate(W / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 42, Math.sin(a) * 42, 9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  title(ctx, 'EMBER CUP', W / 2, 300, 72, '#ffd23f');
  title(ctx, 'POCKET SOCCER LEAGUE', W / 2, 352, 22, '#fff');
  title(ctx, '12 clubs · 5 formations · cup, league, penalties & training', W / 2, 388, 15, '#9fd8ff');
  title(ctx, 'Pass it. Shape it. Finish it. Stamina is real — sprint wisely.', W / 2, 412, 14, '#cfe8c9');
  if (button(ctx, input, W / 2 - 130, 460, 260, 56, '▶  PLAY', { size: 20 })) return 'modes';
  if (button(ctx, input, W / 2 - 130, 530, 260, 44, 'HOW TO PLAY', { size: 15 })) return 'howto';
  title(ctx, 'Keyboard + mouse · works fully offline · an original game', W / 2, 610, 12, 'rgba(255,255,255,0.55)');
  return null;
}

export function drawHowTo(ctx, G, input) {
  ctx.fillStyle = '#0d2818'; ctx.fillRect(0, 0, W, H);
  panel(ctx, 240, 60, 800, 560);
  title(ctx, 'HOW TO PLAY', W / 2, 100, 30, '#ffd23f');
  const lines = [
    ['MOVE', 'WASD or arrow keys'],
    ['SPRINT', 'Hold SHIFT — drains stamina, walk it back to recover'],
    ['PASS', 'SPACE or J — aims at the best team-mate in your direction; click the pitch to pass there'],
    ['THROUGH BALL', 'E — splits the defence for a runner'],
    ['SHOOT', 'Hold K or L to charge power, release to shoot — aim with the mouse'],
    ['SLIDE TACKLE', 'X — wins the ball, but mistime it and it is a foul'],
    ['PAUSE / MUTE', 'P pauses · M mutes · R resets the ball in training'],
    ['CONTROL', 'You always control the player nearest the ball — the gold ring is you'],
    ['SET PIECES', 'Throw-ins, corners, goal kicks and free kicks are automatic'],
    ['WINNING', 'Cup ties go to penalties if level. League is 5 rounds, most points wins.'],
  ];
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  let y = 150;
  for (const [k, v] of lines) {
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 15px sans-serif';
    ctx.fillText(k, 280, y);
    ctx.fillStyle = '#fff'; ctx.font = '14px sans-serif';
    ctx.fillText(v, 460, y);
    y += 42;
  }
  if (button(ctx, input, W / 2 - 90, 556, 180, 44, 'BACK')) return 'title';
  return null;
}

// ---- mode select ------------------------------------------------------------

export function drawModes(ctx, G, input) {
  ctx.fillStyle = '#0d2818'; ctx.fillRect(0, 0, W, H);
  title(ctx, 'PICK YOUR BATTLE', W / 2, 70, 34, '#ffd23f');
  const cw = 340, ch = 150, gap = 24;
  let picked = null;
  MODES.forEach((mode, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = W / 2 - (3 * cw + 2 * gap) / 2 + col * (cw + gap);
    const y = 130 + row * (ch + gap);
    const hover = input.mouseX >= x && input.mouseX <= x + cw && input.mouseY >= y && input.mouseY <= y + ch;
    ctx.fillStyle = hover ? '#1d4e89' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, y, cw, ch, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(mode.label, x + 20, y + 34);
    ctx.fillStyle = '#dfe9df'; ctx.font = '14px sans-serif';
    wrapText(ctx, mode.desc, x + 20, y + 66, cw - 40, 20);
    if (input.clicked && hover) {
      input.clicked = false; sfx.click();
      G.mode = mode.id;
      picked = mode.id === 'pens' ? 'pens-setup' : 'teams';
    }
  });
  if (picked) return picked;
  if (button(ctx, input, 24, H - 56, 120, 40, '← BACK')) return 'title';
  return null;
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW) { ctx.fillText(line, x, yy); line = ''; yy += lh; }
    line += w + ' ';
  }
  ctx.fillText(line, x, yy);
}

// ---- team select ------------------------------------------------------------

export function drawTeams(ctx, G, input) {
  ctx.fillStyle = '#0d2818'; ctx.fillRect(0, 0, W, H);
  const stage = G.selStage; // 'home' or 'away'
  title(ctx, stage === 'home' ? 'PICK YOUR CLUB' : 'PICK YOUR OPPONENT', W / 2, 56, 32, '#ffd23f');
  if (stage === 'away') {
    ctx.fillStyle = '#9fd8ff'; ctx.font = '15px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`You are ${TEAMS.find((t) => t.id === G.homeId).name} — now choose who you face.`, W / 2, 88);
  }
  const cw = 280, ch = 128, gap = 18;
  let picked = null;
  TEAMS.forEach((team, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = W / 2 - (4 * cw + 3 * gap) / 2 + col * (cw + gap);
    const y = 116 + row * (ch + gap);
    const hover = input.mouseX >= x && input.mouseX <= x + cw && input.mouseY >= y && input.mouseY <= y + ch;
    const isPicked = stage === 'home' ? G.homeId === team.id : G.awayId === team.id;
    const disabled = stage === 'away' && team.id === G.homeId;
    ctx.fillStyle = isPicked ? '#ffd23f' : hover && !disabled ? '#1d4e89' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, y, cw, ch, 10); ctx.fill();
    if (disabled) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(ctx, x, y, cw, ch, 10); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1; ctx.stroke();
    // Shirt chip.
    ctx.fillStyle = team.col;
    roundRect(ctx, x + 14, y + 14, 44, 44, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(team.short, x + 36, y + 37);
    ctx.fillStyle = isPicked ? '#1a1a1a' : '#fff';
    ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(team.name, x + 70, y + 26);
    ctx.fillStyle = isPicked ? '#333' : '#cfe8c9'; ctx.font = '12px sans-serif';
    ctx.fillText(team.style, x + 70, y + 46);
    // Stat bars.
    const stats = [['ATK', team.atk], ['DEF', team.def], ['SPD', team.spd]];
    stats.forEach(([lab, v], si) => {
      const bx = x + 14 + si * 88, by = y + 78;
      ctx.fillStyle = isPicked ? '#333' : '#9fd8ff'; ctx.font = 'bold 10px sans-serif';
      ctx.fillText(lab, bx, by);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(bx, by + 8, 76, 7);
      ctx.fillStyle = '#7dff8a';
      ctx.fillRect(bx, by + 8, 76 * (v / 100), 7);
    });
    if (input.clicked && hover && !disabled) {
      input.clicked = false; sfx.click();
      if (stage === 'home') {
        G.homeId = team.id;
        if (G.mode === 'quick' || G.mode === 'pens') G.selStage = 'away';
        else { G.selStage = 'setup'; picked = 'setup'; }
      } else { G.awayId = team.id; G.selStage = 'setup'; picked = 'setup'; }
    }
  });
  if (picked) return picked;
  if (button(ctx, input, 24, H - 56, 120, 40, '← BACK')) return stage === 'away' ? 'teams-home' : 'modes';
  return null;
}

// ---- setup: formation / difficulty / length ---------------------------------

export function drawSetup(ctx, G, input) {
  ctx.fillStyle = '#0d2818'; ctx.fillRect(0, 0, W, H);
  const home = TEAMS.find((t) => t.id === G.homeId);
  title(ctx, `${home.name} — MATCH SETUP`, W / 2, 60, 30, '#ffd23f');
  // Formation.
  ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('FORMATION', 180, 130);
  FORMATION_NAMES.forEach((f, i) => {
    if (button(ctx, input, 180 + i * 170, 146, 150, 44, f, { active: G.homeForm === f })) { G.homeForm = f; sfx.click(); }
  });
  // Difficulty.
  ctx.fillText('DIFFICULTY', 180, 230);
  Object.entries(DIFFICULTY).forEach(([id, d], i) => {
    if (button(ctx, input, 180 + i * 170, 246, 150, 44, d.label, { active: G.difficulty === id })) { G.difficulty = id; sfx.click(); }
  });
  // Match length.
  ctx.fillText('MATCH LENGTH', 180, 330);
  MATCH_LENGTHS.forEach((len, i) => {
    if (button(ctx, input, 180 + i * 170, 346, 150, 44, len.label, { active: G.lengthId === len.id })) { G.lengthId = len.id; sfx.click(); }
  });
  // Opponent (quick match and penalties show it; cup/league pick it for you).
  if (G.mode === 'quick' || G.mode === 'pens') {
    const away = TEAMS.find((t) => t.id === G.awayId);
    ctx.fillText('OPPONENT', 180, 430);
    ctx.fillStyle = away.col; roundRect(ctx, 180, 446, 40, 40, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 17px sans-serif';
    ctx.fillText(`${away.name}  ·  ATK ${away.atk} DEF ${away.def} SPD ${away.spd}`, 234, 467);
    if (button(ctx, input, 180, 500, 200, 40, 'CHANGE OPPONENT')) { G.selStage = 'away'; return 'teams'; }
  } else if (G.mode === 'training') {
    ctx.fillStyle = '#cfe8c9'; ctx.font = '14px sans-serif';
    ctx.fillText('Training: no clock, no score — practise passing, shooting and tackling.', 180, 450);
  } else {
    ctx.fillStyle = '#cfe8c9'; ctx.font = '14px sans-serif';
    ctx.fillText(G.mode === 'cup' ? 'Ember Cup: 8 clubs, knockout. Lose and you are out.' : 'Ember League: 6 clubs, 5 rounds. Most points wins.', 180, 450);
  }
  if (button(ctx, input, W / 2 - 130, 570, 260, 56, '⚽  KICK OFF', { size: 20 })) return 'kickoff';
  if (button(ctx, input, 24, H - 56, 120, 40, '← BACK')) return 'teams';
  return null;
}

// ---- pause / half / full -----------------------------------------------------

export function drawPause(ctx, G, input) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 220, 170, 440, 330);
  title(ctx, 'PAUSED', W / 2, 215, 34, '#ffd23f');
  if (button(ctx, input, W / 2 - 130, 260, 260, 46, 'RESUME')) return 'resume';
  if (button(ctx, input, W / 2 - 130, 318, 260, 46, 'RESTART MATCH')) return 'restart';
  if (button(ctx, input, W / 2 - 130, 376, 260, 46, G.muted ? 'UNMUTE (M)' : 'MUTE (M)')) return 'mute';
  if (button(ctx, input, W / 2 - 130, 434, 260, 46, 'QUIT TO MENU')) return 'quit';
  return null;
}

export function drawHalf(ctx, G, input) {
  const m = G.match;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 300, 120, 600, 420);
  title(ctx, 'HALF-TIME', W / 2, 165, 34, '#ffd23f');
  title(ctx, `${m.home.name}  ${m.score[0]} - ${m.score[1]}  ${m.away.name}`, W / 2, 215, 26, '#fff');
  statLines(ctx, m, 260);
  if (button(ctx, input, W / 2 - 130, 470, 260, 50, 'SECOND HALF ▶', { size: 17 })) return 'second-half';
  return null;
}

export function drawFull(ctx, G, input) {
  const m = G.match;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 320, 80, 640, 560);
  const result = m.score[0] === m.score[1] ? 'DRAW' : m.score[0] > m.score[1] ? `${m.home.name.toUpperCase()} WIN` : `${m.away.name.toUpperCase()} WIN`;
  title(ctx, 'FULL TIME', W / 2, 125, 34, '#ffd23f');
  title(ctx, `${m.home.name}  ${m.score[0]} - ${m.score[1]}  ${m.away.name}`, W / 2, 170, 26, '#fff');
  title(ctx, result, W / 2, 205, 18, '#9fd8ff');
  if (m.motm) {
    title(ctx, `★ Man of the match: ${m.motm.name} (${m.motm.team === 0 ? m.home.short : m.away.short})`, W / 2, 232, 15, '#ffd23f');
  }
  if (m.goalscorers[0].length || m.goalscorers[1].length) {
    ctx.fillStyle = '#cfe8c9'; ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
    const g0 = m.goalscorers[0].join(', ') || '—';
    const g1 = m.goalscorers[1].join(', ') || '—';
    ctx.fillText(`Goals ${m.home.short}: ${g0}`, W / 2, 256);
    ctx.fillText(`Goals ${m.away.short}: ${g1}`, W / 2, 276);
  }
  statLines(ctx, m, 300);
  let y = 560;
  if (button(ctx, input, W / 2 - 280, y, 170, 46, 'REMATCH')) return 'rematch';
  if (G.mode === 'cup' || G.mode === 'league') {
    if (button(ctx, input, W / 2 - 85, y, 170, 46, G.pendingCup && G.pendingCup.draw ? 'PENALTIES ▶' : G.mode === 'cup' ? 'CUP ▶' : 'LEAGUE ▶')) return 'advance';
  }
  if (button(ctx, input, W / 2 + 110, y, 170, 46, 'MENU')) return 'menu';
  return null;
}

function statLines(ctx, m, y0) {
  const s = m.stats;
  const rows = [
    ['Shots', s.shots], ['On target', s.onTarget], ['Possession %', s.poss],
    ['Passes', s.passes], ['Passes completed', s.passesOk], ['Tackles', s.tackles],
    ['Corners', s.corners], ['Fouls', s.fouls],
  ];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9fd8ff'; ctx.font = 'bold 13px sans-serif';
  ctx.fillText(m.home.short, W / 2 - 180, y0 - 8);
  ctx.fillText(m.away.short, W / 2 + 180, y0 - 8);
  let y = y0 + 14;
  for (const [label, vals] of rows) {
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif';
    ctx.fillText(String(vals[0]), W / 2 - 180, y);
    ctx.fillStyle = '#cfe8c9'; ctx.font = '13px sans-serif';
    ctx.fillText(label, W / 2, y);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif';
    ctx.fillText(String(vals[1]), W / 2 + 180, y);
    y += 24;
  }
}

// ---- cup bracket --------------------------------------------------------------

export function drawBracket(ctx, G, input) {
  const cup = G.cup;
  ctx.fillStyle = '#0d2818'; ctx.fillRect(0, 0, W, H);
  title(ctx, `EMBER CUP — ${cup.round.toUpperCase()}`, W / 2, 60, 30, '#ffd23f');
  if (cup.champion) {
    title(ctx, `🏆 ${cup.champion.name} LIFT THE EMBER CUP!`, W / 2, 120, 26, '#ffd23f');
    title(ctx, cup.champion.id === G.homeId ? 'You did it. Champions!' : 'Better luck next season.', W / 2, 160, 16, '#fff');
    if (button(ctx, input, W / 2 - 110, 220, 220, 48, 'BACK TO MENU')) return 'menu';
    return null;
  }
  if (cup.out) {
    title(ctx, 'KNOCKED OUT', W / 2, 120, 30, '#ff5d5d');
    title(ctx, 'The cup run ends here. The league still awaits.', W / 2, 160, 16, '#fff');
    if (button(ctx, input, W / 2 - 110, 220, 220, 48, 'BACK TO MENU')) return 'menu';
    return null;
  }
  const userTie = cup.ties.find((t) => t.score === null && (t.home.id === G.homeId || t.away.id === G.homeId));
  cup.ties.forEach((tie, i) => {
    const y = 120 + i * 96;
    panel(ctx, W / 2 - 320, y, 640, 80);
    tieRow(ctx, tie, W / 2, y + 40, tie === userTie);
  });
  if (userTie) {
    if (button(ctx, input, W / 2 - 160, 540, 320, 54, `PLAY: ${userTie.home.short} v ${userTie.away.short}`, { size: 17 })) return 'play-cup-tie';
  } else {
    title(ctx, 'Waiting for the other ties…', W / 2, 540, 16, '#9fd8ff');
  }
  if (button(ctx, input, 24, H - 56, 120, 40, '← MENU')) return 'menu';
  return null;
}

function tieRow(ctx, tie, cx, y, isUser) {
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillStyle = isUser ? '#ffd23f' : '#fff'; ctx.font = 'bold 17px sans-serif';
  ctx.fillText(tie.home.name, cx - 60, y);
  ctx.textAlign = 'left';
  ctx.fillText(tie.away.name, cx + 60, y);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 20px sans-serif';
  ctx.fillText(tie.score ? `${tie.score[0]} - ${tie.score[1]}${tie.pens ? `  (pens ${tie.pens})` : ''}` : 'v', cx, y);
}

// ---- league table --------------------------------------------------------------

export function drawTable(ctx, G, input) {
  const league = G.league;
  ctx.fillStyle = '#0d2818'; ctx.fillRect(0, 0, W, H);
  title(ctx, `EMBER LEAGUE — ROUND ${Math.min(league.roundIdx + 1, 5)} OF 5`, W / 2, 56, 30, '#ffd23f');
  if (league.champion) {
    title(ctx, `🏆 ${league.champion.name} WIN THE LEAGUE!`, W / 2, 110, 26, '#ffd23f');
    if (button(ctx, input, W / 2 - 110, 160, 220, 48, 'BACK TO MENU')) return 'menu';
  }
  const rows = leagueTable(league);
  panel(ctx, W / 2 - 380, 100, 760, 40 + rows.length * 36);
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText('#', W / 2 - 360, 122);
  ctx.fillText('CLUB', W / 2 - 330, 122);
  const cols = [['P', 150], ['W', 195], ['D', 235], ['L', 275], ['GF', 315], ['GA', 355], ['GD', 395], ['PTS', 445]];
  // header offsets relative to panel centre
  ctx.textAlign = 'center';
  for (const [lab, off] of cols) ctx.fillText(lab, W / 2 - 190 + off, 122);
  rows.forEach((r, i) => {
    const y = 122 + (i + 1) * 36;
    const isUser = r.team.id === G.homeId;
    ctx.fillStyle = isUser ? '#ffd23f' : '#fff';
    ctx.textAlign = 'left';
    ctx.fillText(String(i + 1), W / 2 - 360, y);
    ctx.fillText(r.team.name, W / 2 - 330, y);
    ctx.textAlign = 'center';
    const vals = [r.p, r.w, r.d, r.l, r.gf, r.ga, r.gf - r.ga, r.pts];
    vals.forEach((v, vi) => {
      ctx.font = vi === 7 ? 'bold 14px sans-serif' : '13px sans-serif';
      ctx.fillText(String(v), W / 2 - 190 + cols[vi][1], y);
    });
  });
  // Next fixture.
  const fx = league.rounds[league.roundIdx] && league.rounds[league.roundIdx].find((f) => f.home.id === G.homeId || f.away.id === G.homeId);
  if (fx && !league.champion) {
    if (button(ctx, input, W / 2 - 180, 480, 360, 54, `PLAY: ${fx.home.short} v ${fx.away.short}`, { size: 17 })) return 'play-league-fixture';
    title(ctx, 'Other results are simulated when your match ends.', W / 2, 556, 13, '#9fd8ff');
  }
  if (button(ctx, input, 24, H - 56, 120, 40, '← MENU')) return 'menu';
  return null;
}

// ---- penalty shootout ----------------------------------------------------------

export function createPens(homeId, awayId, difficulty) {
  const home = TEAMS.find((t) => t.id === homeId);
  const away = TEAMS.find((t) => t.id === awayId);
  return {
    home, away, difficulty, rng: mulberry32((Math.random() * 1e9) | 0),
    score: [0, 0], taken: [0, 0], turn: 0, // turn 0..9 (even = user kicks)
    phase: 'aim', phaseT: 0, aimX: 0.5, aimY: 0.3, power: 0,
    gkX: 0.5, dive: 0, ballX: 0.5, ballY: 0.5, ballT: 0,
    result: '', log: [], winner: null, over: false, savedBy: '',
  };
}

export function stepPens(p, dt, input) {
  p.phaseT += dt;
  const userKicks = p.turn % 2 === 0;
  if (p.over) return;
  if (p.phase === 'aim' && userKicks) {
    // Move the aim reticle with mouse or arrows.
    if (input.mouseActive) { p.aimX = clamp(input.mouseX / W, 0.12, 0.88); p.aimY = clamp(input.mouseY / H, 0.1, 0.62); }
    if (input.left) p.aimX = clamp(p.aimX - dt * 0.6, 0.08, 0.92);
    if (input.right) p.aimX = clamp(p.aimX + dt * 0.6, 0.08, 0.92);
    if (input.up) p.aimY = clamp(p.aimY - dt * 0.5, 0.05, 0.65);
    if (input.down) p.aimY = clamp(p.aimY + dt * 0.5, 0.05, 0.65);
    if (input.shootHeld) p.power = clamp(p.power + dt * 1.4, 0, 1);
    if (input.shootReleased) {
      resolveUserKick(p);
      input.shootReleased = false; input.shootPower = 0;
    }
    // Mouse click also shoots with medium power (but not on the buttons below).
    if (input.clicked && input.mouseY < 600) {
      input.clicked = false;
      p.power = 0.65; resolveUserKick(p);
    }
  } else if (p.phase === 'dive' && !userKicks) {
    // You are the keeper: pick a side with A/D or arrows before the kick.
    if (input.left || input.keys.has('a')) p.dive = -1;
    if (input.right || input.keys.has('d')) p.dive = 1;
    if (p.phaseT > 1.4) resolveAiKick(p);
  } else if (p.phase === 'fly') {
    p.ballT += dt * 2.2;
    if (p.ballT >= 1) {
      p.phase = 'result'; p.phaseT = 0;
      p.log.unshift(p.result);
      advancePens(p);
    }
  } else if (p.phase === 'result') {
    if (p.phaseT > 1.5 && !p.over) {
      p.phase = p.turn % 2 === 0 ? 'aim' : 'dive';
      p.phaseT = 0; p.power = 0; p.ballT = 0; p.dive = 0; p.gkX = 0.5;
    }
  }
}

function resolveUserKick(p) {
  const diff = DIFFICULTY[p.difficulty] || DIFFICULTY.pro;
  // Keeper dives: reads the aim with probability by difficulty.
  const read = p.rng() < diff.gk;
  const dive = read ? (p.aimX < 0.5 ? -1 : 1) * (0.55 + p.rng() * 0.4) : (p.rng() < 0.5 ? -1 : 1) * (0.4 + p.rng() * 0.5);
  p.gkX = clamp(0.5 + dive * 0.42, 0.05, 0.95);
  p.ballX = p.aimX; p.ballY = p.aimY;
  const distToGk = Math.abs(p.aimX - p.gkX) + Math.abs(p.aimY - 0.35) * 0.5;
  const nearPost = p.aimX < 0.14 || p.aimX > 0.86 || p.aimY < 0.08;
  let scored = true, why = 'GOAL!';
  if (nearPost && p.power > 0.75 && p.rng() < 0.45) { scored = false; why = 'OFF THE POST!'; sfx.post(); }
  else if (nearPost && p.power > 0.85 && p.rng() < 0.3) { scored = false; why = 'WIDE!'; sfx.groan(); }
  else if (distToGk < 0.16) { scored = false; why = 'SAVED!'; sfx.save(); }
  if (scored) { p.score[0]++; sfx.cheer(true); } else if (why === 'GOAL!') { p.score[0]++; }
  p.taken[0]++;
  p.result = `${why}  ${p.home.short} ${p.score[0]} - ${p.score[1]} ${p.away.short}`;
  p.phase = 'fly'; p.phaseT = 0; p.ballT = 0;
}

function resolveAiKick(p) {
  const aimX = 0.1 + p.rng() * 0.8, aimY = 0.08 + p.rng() * 0.5;
  p.ballX = aimX; p.ballY = aimY;
  // Your dive: correct side + close = save.
  const diveSide = p.dive === 0 ? (p.rng() < 0.5 ? -1 : 1) : p.dive;
  p.gkX = clamp(0.5 + diveSide * 0.42, 0.05, 0.95);
  const distToGk = Math.abs(aimX - p.gkX);
  let scored = true, why = 'GOAL!';
  if (distToGk < 0.15 && p.rng() < 0.8) { scored = false; why = 'YOU SAVE IT!'; sfx.save(); }
  else if ((aimX < 0.12 || aimX > 0.88) && p.rng() < 0.18) { scored = false; why = 'THEY MISS!'; sfx.groan(); }
  if (scored) { p.score[1]++; sfx.cheer(false); }
  p.taken[1]++;
  p.result = `${why}  ${p.home.short} ${p.score[0]} - ${p.score[1]} ${p.away.short}`;
  p.phase = 'fly'; p.phaseT = 0; p.ballT = 0;
}

function advancePens(p) {
  p.turn++;
  const [a, b] = p.score, [ta, tb] = p.taken;
  const remainingA = 5 - ta, remainingB = 5 - tb;
  if (ta >= 5 && tb >= 5) {
    if (a !== b) { p.winner = a > b ? 0 : 1; p.over = true; }
    else if (ta === tb && ta > 5) { p.winner = a > b ? 0 : 1; p.over = true; }
  } else if (ta >= 5 && a > b + remainingB) { p.winner = 0; p.over = true; }
  else if (tb >= 5 && b > a + remainingA) { p.winner = 1; p.over = true; }
  if (p.over) {
    p.result = (p.winner === 0 ? p.home.name : p.away.name) + ' WIN THE SHOOTOUT!';
    if (p.winner === 0) sfx.cheer(true);
  }
}

export function drawPens(ctx, p, input, t) {
  ctx.fillStyle = '#0d2818'; ctx.fillRect(0, 0, W, H);
  // Stands.
  ctx.fillStyle = '#12263a'; ctx.fillRect(0, 0, W, 120);
  const rng = mulberry32(99);
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = ['#e8e8e8', '#ffd23f', '#e8442e', '#2e7fe8', '#1fae6b'][i % 5];
    ctx.fillRect(rng() * W, 8 + rng() * 100, 3, 3);
  }
  // Pitch strip.
  ctx.fillStyle = '#2f9e4f'; ctx.fillRect(0, 120, W, H - 120);
  ctx.fillStyle = '#2a8f47'; ctx.fillRect(0, 120, W, 60);
  // Goal (front-on).
  const gx = 340, gy = 170, gw = 600, gh = 250;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(gx, gy, gw, gh);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
  for (let i = 1; i < 12; i++) { ctx.beginPath(); ctx.moveTo(gx + i * gw / 12, gy); ctx.lineTo(gx + i * gw / 12, gy + gh); ctx.stroke(); }
  for (let j = 1; j < 6; j++) { ctx.beginPath(); ctx.moveTo(gx, gy + j * gh / 6); ctx.lineTo(gx + gw, gy + j * gh / 6); ctx.stroke(); }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 6;
  ctx.strokeRect(gx, gy, gw, gh);
  // Keeper.
  const kx = gx + p.gkX * gw;
  const ky = gy + gh - 40 + (p.phase === 'fly' ? -30 : 0);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.arc(kx, ky, 22, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7a5b00'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#222'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('1', kx, ky);
  // Kicker + ball.
  const bx = W / 2, by = 640;
  ctx.fillStyle = p.turn % 2 === 0 ? p.home.col : p.away.col;
  ctx.beginPath(); ctx.arc(bx, by - 30, 20, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  let ballPx = bx, ballPy = by - 70;
  if (p.phase === 'fly') {
    const e = p.ballT;
    ballPx = bx + (gx + p.ballX * gw - bx) * e;
    ballPy = (by - 70) + (gy + p.ballY * gh - (by - 70)) * e;
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(ballPx, ballPy, 10, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5; ctx.stroke();
  // Aim reticle.
  if (p.phase === 'aim' && p.turn % 2 === 0) {
    const ax = gx + p.aimX * gw, ay = gy + p.aimY * gh;
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ax, ay, 16 + Math.sin(t * 6) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax - 22, ay); ctx.lineTo(ax + 22, ay); ctx.moveTo(ax, ay - 22); ctx.lineTo(ax, ay + 22); ctx.stroke();
  }
  // Scoreboard.
  title(ctx, `${p.home.short}  ${p.score[0]} - ${p.score[1]}  ${p.away.short}`, W / 2, 470, 30, '#fff');
  title(ctx, `Kicks: ${p.home.short} ${p.taken[0]} · ${p.away.short} ${p.taken[1]}`, W / 2, 500, 14, '#9fd8ff');
  // Instructions / result.
  let msg = '';
  if (p.over) msg = p.result;
  else if (p.phase === 'aim') msg = p.turn % 2 === 0 ? 'YOUR KICK — move the target, hold K for power, release to shoot (or click)' : '';
  else if (p.phase === 'dive') msg = 'YOU ARE THE KEEPER — press ◀ or ▶ to dive, then wait for the kick';
  else if (p.phase === 'fly' || p.phase === 'result') msg = p.result;
  title(ctx, msg, W / 2, 540, 20, p.over ? '#ffd23f' : '#fff');
  if (p.phase === 'aim' && p.power > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, W / 2 - 110, 560, 220, 14, 6); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(W / 2 - 110, 560, 220 * p.power, 14);
  }
  // Kick log.
  ctx.fillStyle = '#cfe8c9'; ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
  p.log.slice(0, 4).forEach((l, i) => ctx.fillText(l, W / 2, 600 + i * 18));
  if (p.over && button(ctx, input, W / 2 - 110, 640, 220, 46, 'BACK TO MENU')) return 'menu';
  if (!p.over && button(ctx, input, 24, H - 56, 120, 40, '← QUIT')) return 'menu';
  return null;
}
