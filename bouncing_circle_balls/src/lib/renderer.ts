import { Ball, SimPhase, ExplosionParticle } from "./types";
import { length, normalizeAngle } from "./vec2";
import { GAP_DEG } from "./physics";

const TWO_PI = Math.PI * 2;

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  balls: Ball[],
  ringAngle: number,
  ringRadius: number,
  centerX: number,
  centerY: number,
  phase: SimPhase,
  explosionParticles: ExplosionParticle[],
  dpr: number
) {
  const w = canvas.width;
  const h = canvas.height;

  // Motion trail: fade previous frame instead of clearing
  // More fade = shorter trails
  const fadeAlpha = phase === "climax" || phase === "chaos" ? 0.08 : 0.12;
  ctx.fillStyle = `rgba(0, 0, 0, ${fadeAlpha})`;
  ctx.fillRect(0, 0, w, h);

  if (phase === "exploded") {
    drawExplosion(ctx, explosionParticles, centerX, centerY);
    return;
  }

  // Draw ring
  drawRing(ctx, ringAngle, ringRadius, centerX, centerY, phase, dpr);

  // Draw balls (back to front by spawn time for nice layering)
  const sortedBalls = [...balls].sort((a, b) => a.spawnTime - b.spawnTime);
  for (const ball of sortedBalls) {
    drawBall(ctx, ball, phase, dpr);
  }
}

function drawRing(
  ctx: CanvasRenderingContext2D,
  ringAngle: number,
  radius: number,
  cx: number,
  cy: number,
  phase: SimPhase,
  dpr: number
) {
  const gapHalf = ((GAP_DEG / 2) * Math.PI) / 180;
  const gapStart = normalizeAngle(ringAngle - gapHalf);
  const gapEnd = normalizeAngle(ringAngle + gapHalf);

  ctx.save();

  // No outer glow for the ring
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4 * dpr;
  ctx.lineCap = "round";

  // Draw arc from gapEnd to gapStart (the solid part)
  ctx.beginPath();
  ctx.arc(cx, cy, radius, gapEnd, gapStart, false);
  ctx.stroke();



  ctx.restore();
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  ball: Ball,
  phase: SimPhase,
  dpr: number
) {
  const { pos, vel, radius, color, glowColor, trail, rotation } = ball;
  const speed = length(vel);

  // Draw trail
  if (trail.length > 1) {
    const trailAlpha =
      phase === "chaos" || phase === "climax" ? 0.6 : 0.35;
    for (let i = 1; i < trail.length; i++) {
      const t = i / trail.length;
      const alpha = t * trailAlpha;
      const trailRadius = radius * t * 0.6;

      ctx.beginPath();
      ctx.arc(trail[i].x, trail[i].y, trailRadius, 0, TWO_PI);
      ctx.fillStyle =
        color +
        Math.floor(alpha * 255)
          .toString(16)
          .padStart(2, "0");
      ctx.fill();
    }
  }

  ctx.save();
  ctx.translate(pos.x, pos.y);

  // Rotate teardrop based on velocity direction
  const angle = Math.atan2(vel.y, vel.x);
  ctx.rotate(angle + Math.PI / 2);

  // Squash/stretch based on speed
  const stretchFactor = 1 + Math.min(speed / 400, 0.5);
  const squashFactor = 1 / Math.sqrt(stretchFactor);
  ctx.scale(squashFactor, stretchFactor);

  // Glow effect
  ctx.shadowColor = color;
  ctx.shadowBlur = (12 + speed * 0.02) * dpr;

  // Draw teardrop shape
  const r = radius;
  ctx.beginPath();

  // Teardrop: rounded bottom, pointed top
  ctx.moveTo(0, -r * 1.8); // tip

  // Right curve
  ctx.bezierCurveTo(
    r * 1.2, -r * 0.5,
    r * 1.0, r * 0.8,
    0, r * 1.0
  );

  // Left curve (mirror)
  ctx.bezierCurveTo(
    -r * 1.0, r * 0.8,
    -r * 1.2, -r * 0.5,
    0, -r * 1.8
  );

  ctx.closePath();

  // Fill with gradient
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.3, color);
  grad.addColorStop(1, glowColor);
  ctx.fillStyle = grad;
  ctx.fill();

  // Inner highlight
  ctx.beginPath();
  ctx.arc(0, r * 0.1, r * 0.35, 0, TWO_PI);
  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  ctx.fill();

  ctx.restore();
}

function drawExplosion(
  ctx: CanvasRenderingContext2D,
  particles: ExplosionParticle[],
  cx: number,
  cy: number
) {
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 15;

    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * alpha, 0, TWO_PI);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.restore();
  }

  // Flash effect at start
  if (particles.length > 0) {
    const maxLife = Math.max(...particles.map((p) => p.life));
    if (maxLife > 3.5) {
      const flashAlpha = (maxLife - 3.5) / 1.5;
      ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha * 0.3})`;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
  }
}



/**
 * Clear the canvas fully (used on first frame)
 */
export function clearCanvas(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement
) {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}
