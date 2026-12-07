// Ember Cup Soccer — renderer: pitch, stands and crowd, players, ball,
// scoreboard, feed ticker, banners, confetti and goal flash.
import { PX, PY, PW, PH, CX, CY } from './world.js';
import { PITCH, CANVAS, fmtClock, clamp, mulberry32 } from './data.js';

// Crowd dots, seeded once so the stands look the same every load.
const crowdDots = [];
{
  const rng = mulberry32(20261207);
  const add = (x0, x1, y0, y1, n) => {
    for (let i = 0; i < n; i++) {
      crowdDots.push({
        x: x0 + rng() * (x1 - x0), y: y0 + rng() * (y1 - y0),
        c: ['#e8e8e8', '#ffd23f', '#e8442e', '#2e7fe8', '#1fae6b', '#ff7a1a', '#7b2fbe'][Math.floor(rng() * 7)],
        ph: rng() * 6.28, sp: 2 + rng() * 4,
      });
    }
  };
  add(6, PX - 8, PY - 4, PY + PH + 4, 260);        // left stand
  add(PX + PW + 8, CANVAS.w - 6, PY - 4, PY + PH + 4, 260); // right stand
  add(PX - 4, PX + PW + 4, 6, PY - 8, 340);         // top stand (under scoreboard)
}

export function drawBackground(ctx, m, t) {
  ctx.fillStyle = '#0d2818';
  ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
  // Floodlight glow.
  const glow = ctx.createRadialGradient(CX, CY, 80, CX, CY, 720);
  glow.addColorStop(0, 'rgba(190,255,200,0.10)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
  // Stands.
  ctx.fillStyle = '#12263a';
  ctx.fillRect(0, 0, PX - 6, CANVAS.h);
  ctx.fillRect(PX + PW + 6, 0, CANVAS.w - PX - PW - 6, CANVAS.h);
  ctx.fillRect(0, 0, CANVAS.w, PY - 6);
  ctx.fillStyle = '#0a1a28';
  ctx.fillRect(0, PY - 6, CANVAS.w, 6);
  ctx.fillRect(PX - 6, 0, 6, CANVAS.h);
  ctx.fillRect(PX + PW, 0, 6, CANVAS.h);
  // Crowd dots, bouncing with excitement.
  const exc = m ? m.crowd : 0.3;
  for (const d of crowdDots) {
    const jump = Math.abs(Math.sin(t * d.sp + d.ph)) * exc * 5;
    ctx.fillStyle = d.c;
    ctx.fillRect(d.x, d.y - jump, 3, 3);
  }
}

export function drawPitch(ctx) {
  // Mowing stripes.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(PX + (i * PW) / 10, PY, PW / 10, PH);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  // Boundary.
  ctx.strokeRect(PX, PY, PW, PH);
  // Halfway line + centre circle + spot.
  ctx.beginPath(); ctx.moveTo(CX, PY); ctx.lineTo(CX, PY + PH); ctx.stroke();
  ctx.beginPath(); ctx.arc(CX, CY, PITCH.centerR, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(CX, CY, 3, 0, Math.PI * 2); ctx.fill();
  // Penalty boxes (150 deep, 300 wide) and goal areas (60 deep, 180 wide).
  for (const s of [0, 1]) {
    const x0 = s === 0 ? PX : PX + PW - 150;
    ctx.strokeRect(x0, CY - 150, 150, 300);
    const gx0 = s === 0 ? PX : PX + PW - 60;
    ctx.strokeRect(gx0, CY - 90, 60, 180);
    // Penalty spot + arc.
    const sx = s === 0 ? PX + 105 : PX + PW - 105;
    ctx.beginPath(); ctx.arc(sx, CY, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.arc(sx, CY, 70, s === 0 ? -0.93 : Math.PI - 0.93, s === 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
  }
  // Corner arcs (quarter arcs inside the pitch).
  const corners = [
    [PX, PY, 0, Math.PI / 2], [PX + PW, PY, Math.PI / 2, Math.PI],
    [PX, PY + PH, -Math.PI / 2, 0], [PX + PW, PY + PH, Math.PI, Math.PI * 1.5],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 12, a0, a1);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  // side 0 = left goal, 1 = right goal. Net drawn behind the line.
  const gx = side === 0 ? PX : PX + PW;
  const dir = side === 0 ? -1 : 1;
  const top = CY - PITCH.goalHalf, bot = CY + PITCH.goalHalf;
  // Net.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(gx + (dir < 0 ? -PITCH.goalDepth : 0), top, PITCH.goalDepth, bot - top);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(gx + dir * (i * PITCH.goalDepth) / 5, top);
    ctx.lineTo(gx + dir * (i * PITCH.goalDepth) / 5, bot);
    ctx.stroke();
  }
  for (let y = top + 12; y < bot; y += 12) {
    ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + dir * PITCH.goalDepth, y); ctx.stroke();
  }
  // Posts + crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx + dir * PITCH.goalDepth, top); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(gx, bot); ctx.lineTo(gx + dir * PITCH.goalDepth, bot); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillRect(gx - 3, top - 3, 6, 6);
  ctx.fillRect(gx - 3, bot - 3, 6, 6);
}

export function drawPlayers(ctx, m, t) {
  for (const p of m.players) {
    const isCtrl = m.controlled === p;
    const team = p.team === 0 ? m.home : m.away;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + 9, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    // Controlled ring.
    if (isCtrl && p.team === 0) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 19 + Math.sin(t * 5) * 1.5, 0, Math.PI * 2); ctx.stroke();
      // "YOU" tag.
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', p.x, p.y - 26);
    }
    // Body.
    const shirt = p.role === 'GK' ? '#ffd23f' : team.col;
    ctx.fillStyle = shirt;
    ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = p.role === 'GK' ? '#7a5b00' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.face) * 13, p.y + Math.sin(p.face) * 13);
    ctx.stroke();
    // Number.
    ctx.fillStyle = p.role === 'GK' ? '#222' : '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Sliding dust.
    if (p.sliding > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.ellipse(p.x - Math.cos(p.face) * 10, p.y - Math.sin(p.face) * 10, 12, 5, p.face, 0, Math.PI * 2); ctx.fill();
    }
    // Stamina bar under the controlled player.
    if (isCtrl && p.team === 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(p.x - 16, p.y + 20, 32, 5);
      ctx.fillStyle = p.stamina < 25 ? '#ff5d5d' : '#7dff8a';
      ctx.fillRect(p.x - 15, p.y + 21, 30 * clamp(p.stamina / 100, 0, 1), 3);
    }
  }
}

export function drawBall(ctx, m) {
  const b = m.ball;
  const lift = b.z || 0;
  // Shadow shrinks as the ball rises.
  const shScale = clamp(1 - lift / 260, 0.45, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(b.x, b.y + 6, 8 * shScale, 3.5 * shScale, 0, 0, Math.PI * 2); ctx.fill();
  const by = b.y - lift * 0.55;
  const r = 8 + lift / 90;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(b.x, by, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(b.x, by, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x - r * 0.55, by - r * 0.4, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + r * 0.55, by + r * 0.35, 1.4, 0, Math.PI * 2); ctx.fill();
  // Pass target hint.
  if (b.target && !b.owner && m.state === 'play') {
    ctx.strokeStyle = 'rgba(255,210,63,0.8)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(b.x, by); ctx.lineTo(b.target.x, b.target.y); ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function drawScoreboard(ctx, m) {
  const w = 420, x = CX - w / 2, y = 6, h = 36;
  ctx.fillStyle = 'rgba(8,20,14,0.92)';
  roundRect(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // Home chip + name.
  ctx.fillStyle = m.home.col;
  roundRect(ctx, x + 8, y + 8, 18, 24, 3); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(m.home.short, x + 32, y + 21);
  // Away.
  ctx.fillStyle = m.away.col;
  roundRect(ctx, x + w - 26, y + 8, 18, 24, 3); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'right';
  ctx.fillText(m.away.short, x + w - 32, y + 21);
  // Score.
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${m.score[0]} - ${m.score[1]}`, CX, y + 21);
  // Clock, in the top stand strip under the board.
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif';
  const clockTxt = m.training ? 'TRAINING' : `${fmtClock(m.clock, m.halfLen * 2)}'  ${m.half === 1 ? '1ST' : '2ND'}`;
  ctx.fillText(clockTxt, CX, y + h + 10);
  // Crowd meter (top right).
  const mx = CANVAS.w - 150, my = 12;
  ctx.fillStyle = 'rgba(8,20,14,0.85)';
  roundRect(ctx, mx, my, 140, 26, 6); ctx.fill();
  ctx.fillStyle = '#9fd8ff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('CROWD', mx + 8, my + 14);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(mx + 52, my + 8, 80, 10);
  ctx.fillStyle = m.crowd > 0.7 ? '#ff5d5d' : '#ffd23f';
  ctx.fillRect(mx + 52, my + 8, 80 * clamp(m.crowd, 0, 1), 10);
  // Mode + difficulty label (top left).
  ctx.fillStyle = 'rgba(8,20,14,0.85)';
  roundRect(ctx, 10, my, 150, 40, 6); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
  const modeTxt = { quick: 'QUICK MATCH', cup: 'EMBER CUP', league: 'EMBER LEAGUE', pens: 'PENALTIES', training: 'TRAINING' }[m.mode] || 'MATCH';
  ctx.fillText(modeTxt, 20, my + 13);
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText(m.difficulty.toUpperCase(), 20, my + 29);
}

export function drawFeed(ctx, m) {
  const y = CANVAS.h - 30;
  ctx.fillStyle = 'rgba(8,20,14,0.92)';
  ctx.fillRect(0, y, CANVAS.w, 30);
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('LIVE', 12, y + 15);
  ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif';
  const latest = m.feed[0];
  if (latest) ctx.fillText(`${latest.min}'  ${latest.text}`, 52, y + 15);
  // Controls hint, right side.
  ctx.fillStyle = '#9fd8ff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right';
  ctx.fillText('WASD move · SHIFT sprint · SPACE pass · E through ball · K shoot · X slide · P pause', CANVAS.w - 12, y + 15);
  ctx.textAlign = 'left';
}

export function drawBanner(ctx, m, t) {
  const b = m.banner;
  if (!b) return;
  const p = clamp(b.t / 0.25, 0, 1);
  const scale = 1 + (1 - p) * 0.6;
  const alpha = b.t > b.dur - 0.4 ? clamp((b.dur - b.t) / 0.4, 0, 1) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(CX, 300);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px sans-serif';
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText(b.text, 0, 0);
  ctx.fillStyle = b.text === 'GOAL!' ? '#ffd23f' : '#fff';
  ctx.fillText(b.text, 0, 0);
  if (b.sub) {
    ctx.font = 'bold 20px sans-serif';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText(b.sub, 0, 48);
    ctx.fillStyle = '#fff';
    ctx.fillText(b.sub, 0, 48);
  }
  ctx.restore();
  if (m.chantT > 0 && m.chant) {
    ctx.save();
    ctx.globalAlpha = clamp(m.chantT, 0, 1);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`♪ ${m.chant} ♪`, CX, 425);
    ctx.restore();
  }
}

export function drawConfetti(ctx, m) {
  for (const c of m.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.col;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function drawGoalFlash(ctx, m) {
  if (m.goalFlash > 0) {
    ctx.fillStyle = `rgba(255,210,63,${m.goalFlash * 0.18})`;
    ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
  }
}

export function drawShotPower(ctx, m, power) {
  if (power <= 0) return;
  const w = 220, x = CX - w / 2, y = CANVAS.h - 64;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 6, y - 6, w + 12, 22, 6); ctx.fill();
  ctx.fillStyle = '#333';
  ctx.fillRect(x, y, w, 10);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#7dff8a'); grad.addColorStop(0.6, '#ffd23f'); grad.addColorStop(1, '#ff5d5d');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w * clamp(power, 0, 1), 10);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('SHOT POWER — release to shoot', CX, y + 26);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawMatch(ctx, m, t) {
  ctx.save();
  if (m.shake > 0.3) ctx.translate((Math.random() - 0.5) * m.shake, (Math.random() - 0.5) * m.shake);
  drawBackground(ctx, m, t);
  drawPitch(ctx);
  drawGoal(ctx, 0);
  drawGoal(ctx, 1);
  drawPlayers(ctx, m, t);
  drawBall(ctx, m);
  drawConfetti(ctx, m);
  ctx.restore();
  drawScoreboard(ctx, m);
  drawFeed(ctx, m);
  drawBanner(ctx, m, t);
  drawGoalFlash(ctx, m);
}
