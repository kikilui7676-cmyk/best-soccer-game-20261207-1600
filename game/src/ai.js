// Ember Cup Soccer — AI: pressing, marking, support runs, goalkeeper
// positioning and dives, and the opponent ball-carrier's decisions.
import { PX, PY, PW, PH, CX, CY, nearestOutfield, doPass, doShoot, doThroughBall, releaseBall } from './world.js';
import { PITCH, DIFFICULTY, clamp, dist, lerp } from './data.js';

const HOME_X = (p, m) => (p.team === 0 ? PX + p.hx : PX + PW - p.hx);
const HOME_Y = (p) => PY + p.hy;

export function updateAI(m, dt) {
  const diff = DIFFICULTY[m.difficulty] || DIFFICULTY.pro;
  const b = m.ball;
  const ballTeam = b.owner ? b.owner.team : b.lastTouch;
  const loose = !b.owner;

  for (const p of m.players) {
    // The human's controlled player is never moved by the AI.
    if (p === m.controlled && p.team === 0) continue;
    if (p.role === 'GK') { updateGK(m, p, dt, diff); continue; }
    if (b.owner === p) { updateCarrier(m, p, dt, diff); continue; }

    // Positioning: formation home shifted by ball phase.
    const attackDir = p.team === 0 ? 1 : -1;
    const ballX01 = (b.x - PX) / PW; // 0..1 across the pitch
    const phase = p.team === 0 ? ballX01 : 1 - ballX01; // 1 = deep in attack
    let tx = HOME_X(p, m) + attackDir * (phase - 0.5) * 260;
    let ty = HOME_Y(p) + (b.y - CY) * 0.28;
    let speedMult = p.team === ballTeam ? 1 : 0.96;

    if (b.owner && b.owner.team === p.team) {
      // Attacking support: spread out, forwards push beyond the ball.
      if (p.role === 'FW') { tx = Math.max(tx, b.x + attackDir * 130); ty = clamp(ty + (p.hy - PH / 2) * 0.4, PY + 40, PY + PH - 40); }
      if (p.role === 'MF') tx = clamp(b.x + attackDir * 40, PX + 60, PX + PW - 60);
      // Run onto a pass aimed at us.
      if (b.target === p) { tx = b.x + b.vx * 0.22; ty = b.y + b.vy * 0.22; }
    } else {
      // Defending: nearest outfielder presses the carrier, others goal-side.
      const carrier = b.owner;
      if (carrier && carrier.team !== p.team) {
        // The presser is the nearest outfielder who is not the human's
        // controlled player (the AI never moves that one).
        const presser = nearestOutfield(m, p.team, carrier.x, carrier.y, m.controlled);
        if (presser === p) {
          tx = carrier.x; ty = carrier.y;
          // A presser sprints without the ball: faster than the dribbler.
          speedMult = 1.22;
        } else {
          // Goal-side marking: stay between the ball and our goal.
          const gx = p.team === 0 ? PX : PX + PW;
          tx = lerp(HOME_X(p, m), gx, 0.25) + (b.x - gx) * 0.12;
          ty = clamp(b.y + (HOME_Y(p) - b.y) * 0.35, PY + 30, PY + PH - 30);
        }
      } else if (loose) {
        // Chase a loose ball if we are the closest of our team (not counting
        // the human's controlled player).
        const chaser = nearestOutfield(m, p.team, b.x, b.y, m.controlled);
        if (chaser === p) { tx = b.x + b.vx * 0.15; ty = b.y + b.vy * 0.15; }
      }
    }

    moveToward(m, p, tx, ty, dt, diff, speedMult);
  }
}

function moveToward(m, p, tx, ty, dt, diff, mult) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) {
    p.vx = lerp(p.vx, 0, 1 - Math.exp(-8 * dt));
    p.vy = lerp(p.vy, 0, 1 - Math.exp(-8 * dt));
  } else {
    const tired = p.stamina < 25 ? 0.86 : 1;
    const sp = p.speed * 2.45 * diff.aiSpeed * tired * (mult || 1);
    const s = Math.min(sp, d * 6);
    p.vx = lerp(p.vx, (dx / d) * s, 1 - Math.exp(-10 * dt));
    p.vy = lerp(p.vy, (dy / d) * s, 1 - Math.exp(-10 * dt));
    p.face = Math.atan2(dy, dx);
    p.sprinting = d > 120 && p.stamina > 30;
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - 11 * dt);
  }
  p.x = clamp(p.x + p.vx * dt, PX + 10, PX + PW - 10);
  p.y = clamp(p.y + p.vy * dt, PY + 10, PY + PH - 10);
  if (p.tackleCd > 0) p.tackleCd -= dt;
  if (p.sliding > 0) p.sliding -= dt;
}

function updateGK(m, gk, dt, diff) {
  const b = m.ball;
  const gx = gk.team === 0 ? PX + 16 : PX + PW - 16;
  // Stay on the line, tracking the ball laterally.
  let ty = CY + (b.y - CY) * 0.42;
  let tx = gx;
  if (b.owner && b.owner.team !== gk.team) {
    // Step out a touch when the carrier is close.
    const d = Math.abs(b.x - gx);
    if (d < 260) tx = gx + (gk.team === 0 ? 1 : -1) * (260 - d) * 0.35;
  }
  if (gk.diving > 0) {
    gk.diving -= dt;
    gk.x += gk.diveVx * dt; gk.y += gk.diveVy * dt;
    gk.x = clamp(gk.x, PX - 20, PX + PW + 20);
    gk.y = clamp(gk.y, PY - 10, PY + PH + 10);
    return;
  }
  const sp = 200 * diff.aiSpeed;
  gk.vx = lerp(gk.vx, clamp(tx - gk.x, -1, 1) * sp, 1 - Math.exp(-10 * dt));
  gk.vy = lerp(gk.vy, clamp(ty - gk.y, -1, 1) * sp, 1 - Math.exp(-10 * dt));
  gk.x = clamp(gk.x + gk.vx * dt, PX - 20, PX + PW + 20);
  gk.y = clamp(gk.y + gk.vy * dt, PY - 10, PY + PH + 10);
  if (gk.distributeT !== undefined && gk.distributeT > 0) {
    // Handled in world.js stepBall; keeper holds position meanwhile.
  }
}

function updateCarrier(m, p, dt, diff) {
  // Opponent (or AI teammate) carrying the ball: dribble, pass or shoot.
  const b = m.ball;
  const goalX = p.team === 0 ? PX + PW : PX;
  const goalY = CY;
  const dGoal = dist(p.x, p.y, goalX, goalY);
  const presser = nearestOutfield(m, 1 - p.team, p.x, p.y, null);
  const pressure = presser ? dist(p.x, p.y, presser.x, presser.y) : 999;

  p.aiT = (p.aiT || 0) + dt;
  if (p.aiT < 0.12 * (2 - diff.aiReact)) return; // reaction time
  p.aiT = 0;

  const err = diff.aiError;
  if (dGoal < 280 && Math.abs(p.y - CY) < 200) {
    // In range: shoot, unless a defender is right on top of us.
    if (pressure > 30 || m.rng() < 0.65) {
      const power = clamp(0.55 + (1 - dGoal / 320) * 0.45 + (m.rng() - 0.5) * err, 0.3, 1);
      doShoot(m, p, power, CY + (m.rng() - 0.5) * 90);
      return;
    }
  }
  if (pressure < 42 && m.rng() < 0.6) {
    // Pressured: pass to the most open mate, or play a through ball.
    if (m.rng() < 0.3 && p.role !== 'DF') { doThroughBall(m, p); return; }
    const mates = m.players.filter((q) => q.team === p.team && q !== p);
    let best = null, bestOpen = -1;
    for (const q of mates) {
      let open = 999;
      for (const o of m.players) if (o.team !== p.team) open = Math.min(open, dist(q.x, q.y, o.x, o.y));
      const fwd = (p.team === 0 ? q.x - p.x : p.x - q.x) / 10;
      if (open + fwd > bestOpen) { bestOpen = open + fwd; best = q; }
    }
    if (best) {
      const dx = best.x - p.x, dy = best.y - p.y, dl = Math.hypot(dx, dy) || 1;
      doPass(m, p, dx / dl, dy / dl);
      return;
    }
  }
  // Dribble toward goal, steering around the nearest defender.
  let dx = goalX - p.x, dy = goalY - p.y;
  const dl = Math.hypot(dx, dy) || 1;
  dx /= dl; dy /= dl;
  if (presser && pressure < 70) {
    // Sidestep the presser.
    const px = p.x - presser.x, py = p.y - presser.y;
    const pl = Math.hypot(px, py) || 1;
    dx += (px / pl) * 0.9; dy += (py / pl) * 0.9;
    const nl = Math.hypot(dx, dy) || 1; dx /= nl; dy /= nl;
  }
  // Keep inside the pitch, prefer the wing when boxed in.
  if (p.y < PY + 50) dy += 0.5;
  if (p.y > PY + PH - 50) dy -= 0.5;
  const sp = p.speed * 2.4 * 0.93 * diff.aiSpeed;
  p.vx = lerp(p.vx, dx * sp, 0.35);
  p.vy = lerp(p.vy, dy * sp, 0.35);
  p.face = Math.atan2(dy, dx);
  p.x = clamp(p.x + p.vx * dt, PX + 10, PX + PW - 10);
  p.y = clamp(p.y + p.vy * dt, PY + 10, PY + PH - 10);
}
