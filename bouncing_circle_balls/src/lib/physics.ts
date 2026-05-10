import { Ball, SimPhase, ExplosionParticle } from "./types";
import {
  sub,
  add,
  scale,
  length,
  normalize,
  dot,
  distance,
  randomRange,
  normalizeAngle,
  isAngleInGap,
} from "./vec2";

const NEON_COLORS = [
  "#FFE135", // yellow
  "#00FFFF", // cyan
  "#39FF14", // green
  "#FF6EC7", // pink
  "#FF6600", // orange
  "#BF40BF", // purple
  "#00CED1", // teal
  "#FF1493", // deep pink
  "#7DF9FF", // electric blue
  "#ADFF2F", // green-yellow
];

function randomColor(): string {
  return NEON_COLORS[Math.floor(Math.random() * NEON_COLORS.length)];
}

function hexToGlow(hex: string): string {
  return hex + "80"; // 50% alpha for glow
}

const MAX_TRAIL_LENGTH = 24;
const MAX_PARTICLES = 800;
const BALL_RADIUS = 8;
const RESTITUTION = 1.0; // Perfectly elastic, no energy lost
const GAP_DEG = 45;
const RING_ROTATION_SPEED = 0.55; // radians per second
const GRAVITY = 0; // No gravity, balls bounce straight

let nextId = 0;

export function createBall(
  cx: number,
  cy: number,
  ringRadius: number,
  color?: string
): Ball {
  const c = color || randomColor();
  // Spawn near center with random offset
  const angle = randomRange(0, Math.PI * 2);
  const dist = randomRange(10, ringRadius * 0.35);
  const speed = randomRange(160, 320); // Faster initial speed
  const velAngle = randomRange(0, Math.PI * 2);

  return {
    id: nextId++,
    pos: {
      x: cx + Math.cos(angle) * dist,
      y: cy + Math.sin(angle) * dist,
    },
    vel: {
      x: Math.cos(velAngle) * speed,
      y: Math.sin(velAngle) * speed,
    },
    radius: BALL_RADIUS,
    color: c,
    glowColor: hexToGlow(c),
    trail: [],
    escaped: false,
    spawnTime: performance.now(),
    rotation: 0,
  };
}

export interface PhysicsEngine {
  balls: Ball[];
  ringAngle: number;
  ringRadius: number;
  centerX: number;
  centerY: number;
  escapedCount: number;
  explosionParticles: ExplosionParticle[];
  exploded: boolean;
  onEscape: (ball: Ball) => void;
  onWallBounce: (ball: Ball) => void;
  onBallBounce: (a: Ball, b: Ball) => void;
}

export function createEngine(
  cx: number,
  cy: number,
  radius: number
): PhysicsEngine {
  const firstBall = createBall(cx, cy, radius, "#FFE135");
  firstBall.pos = { x: cx, y: cy - radius * 0.3 };
  firstBall.vel = { x: 200, y: -160 };

  return {
    balls: [firstBall],
    ringAngle: 0,
    ringRadius: radius,
    centerX: cx,
    centerY: cy,
    escapedCount: 0,
    explosionParticles: [],
    exploded: false,
    onEscape: () => {},
    onWallBounce: () => {},
    onBallBounce: () => {},
  };
}

export function resizeEngine(
  engine: PhysicsEngine,
  cx: number,
  cy: number,
  radius: number
) {
  const scaleX = cx / engine.centerX || 1;
  const scaleY = cy / engine.centerY || 1;
  const scaleR = radius / engine.ringRadius || 1;

  engine.centerX = cx;
  engine.centerY = cy;
  engine.ringRadius = radius;

  for (const ball of engine.balls) {
    // Re-center balls relative to new center
    ball.pos.x = cx + (ball.pos.x - engine.centerX) * scaleR;
    ball.pos.y = cy + (ball.pos.y - engine.centerY) * scaleR;
  }
}

export function getPhase(ballCount: number, exploded: boolean): SimPhase {
  if (exploded) return "exploded";
  if (ballCount <= 1) return "single";
  if (ballCount <= 16) return "early";
  if (ballCount <= 100) return "crowded";
  if (ballCount <= 500) return "chaos";
  return "climax";
}

export function updateEngine(engine: PhysicsEngine, dt: number) {
  if (engine.exploded) {
    updateExplosion(engine, dt);
    return;
  }

  // Cap dt to prevent physics explosions on tab-switch
  dt = Math.min(dt, 0.033);

  const { balls, centerX: cx, centerY: cy, ringRadius } = engine;

  // Periodic speedup based on ball count
  const timeScale = 1 + balls.length * 0.005;
  dt *= timeScale;
  const gapHalf = ((GAP_DEG / 2) * Math.PI) / 180;

  // Rotate ring
  engine.ringAngle += RING_ROTATION_SPEED * dt;
  engine.ringAngle = normalizeAngle(engine.ringAngle);

  const gapCenter = engine.ringAngle;
  const gapStart = gapCenter - gapHalf;
  const gapEnd = gapCenter + gapHalf;

  const toRemove: Set<number> = new Set();
  const toSpawn: Ball[] = [];

  // Update positions
  for (const ball of balls) {
    // Apply very low gravity
    ball.vel.y += GRAVITY * dt;

    // Cap maximum speed
    const speed = length(ball.vel);
    const maxSpeed = 500 + balls.length * 0.5;
    if (speed > maxSpeed) {
      ball.vel = scale(normalize(ball.vel), maxSpeed);
    }

    // Update position
    ball.pos.x += ball.vel.x * dt;
    ball.pos.y += ball.vel.y * dt;

    // Update rotation based on velocity
    ball.rotation += speed * dt * 0.02;

    // Update trail
    ball.trail.push({ x: ball.pos.x, y: ball.pos.y });
    if (ball.trail.length > MAX_TRAIL_LENGTH) {
      ball.trail.shift();
    }
  }

  // Wall collision
  for (const ball of balls) {
    const dx = ball.pos.x - cx;
    const dy = ball.pos.y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const effectiveRadius = ringRadius - ball.radius;

    if (dist > ringRadius * 4) {
      toRemove.add(ball.id);
    }

    if (ball.escaped) continue;

    if (dist >= effectiveRadius) {
      const ballAngle = Math.atan2(dy, dx);

      if (isAngleInGap(ballAngle, gapStart, gapEnd)) {
        // Ball is escaping through gap
        if (dist > ringRadius + ball.radius) {
          ball.escaped = true;

          // Spawn 2 new balls
          if (balls.length + toSpawn.length - toRemove.size < MAX_PARTICLES) {
            const b1 = createBall(cx, cy, ringRadius);
            const b2 = createBall(cx, cy, ringRadius);
            toSpawn.push(b1, b2);
          }

          engine.onEscape(ball);
        }
      } else {
        // Bounce off wall
        const normal = normalize({ x: -dx, y: -dy });

        // Position correction
        ball.pos.x = cx + normal.x * -effectiveRadius;
        ball.pos.y = cy + normal.y * -effectiveRadius;

        // Reflect velocity
        const velDotNormal = dot(ball.vel, normal);
        if (velDotNormal < 0) {
          // Only bounce if moving outward
          ball.vel.x -= 2 * velDotNormal * normal.x;
          ball.vel.y -= 2 * velDotNormal * normal.y;

          // Apply restitution
          ball.vel.x *= RESTITUTION;
          ball.vel.y *= RESTITUTION;

          engine.onWallBounce(ball);
        }
      }
    }
  }

  // Ball-ball collision (simple O(n²) — fine up to ~800 balls on mobile)
  for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.escaped) continue;
      
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.escaped) continue;
        
        const diff = sub(b.pos, a.pos);
      const dist = length(diff);
      const minDist = a.radius + b.radius;

      if (dist < minDist && dist > 0.001) {
        const normal = scale(diff, 1 / dist);
        const overlap = minDist - dist;

        // Separate balls
        a.pos.x -= normal.x * overlap * 0.5;
        a.pos.y -= normal.y * overlap * 0.5;
        b.pos.x += normal.x * overlap * 0.5;
        b.pos.y += normal.y * overlap * 0.5;

        // Elastic collision response
        const relVel = sub(a.vel, b.vel);
        const velAlongNormal = dot(relVel, normal);

        if (velAlongNormal > 0) {
          const impulse = (1 + RESTITUTION) * velAlongNormal / 2; // Better ball collision formula
          a.vel.x -= impulse * normal.x;
          a.vel.y -= impulse * normal.y;
          b.vel.x += impulse * normal.x;
          b.vel.y += impulse * normal.y;

          engine.onBallBounce(a, b);
        }
      }
    }
  }

  // Remove escaped balls and add new ones
  if (toRemove.size > 0) {
    engine.balls = engine.balls.filter((b) => !toRemove.has(b.id));
    engine.escapedCount += toRemove.size;
  }

  for (const b of toSpawn) {
    engine.balls.push(b);
  }

  // Check for max particles → explosion
  if (engine.balls.length >= MAX_PARTICLES && !engine.exploded) {
    triggerExplosion(engine);
  }
}

function triggerExplosion(engine: PhysicsEngine) {
  engine.exploded = true;
  const { centerX: cx, centerY: cy } = engine;

  // Convert all balls to explosion particles
  for (const ball of engine.balls) {
    const angle = Math.atan2(ball.pos.y - cy, ball.pos.x - cx);
    const speed = randomRange(200, 800);
    engine.explosionParticles.push({
      x: ball.pos.x,
      y: ball.pos.y,
      vx: Math.cos(angle) * speed + ball.vel.x * 0.5,
      vy: Math.sin(angle) * speed + ball.vel.y * 0.5,
      color: ball.color,
      life: randomRange(1.5, 4),
      maxLife: randomRange(1.5, 4),
      size: ball.radius * randomRange(1, 3),
    });
  }

  // Add extra sparkle particles
  for (let i = 0; i < 300; i++) {
    const angle = randomRange(0, Math.PI * 2);
    const speed = randomRange(100, 1200);
    engine.explosionParticles.push({
      x: cx + randomRange(-20, 20),
      y: cy + randomRange(-20, 20),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color: randomColor(),
      life: randomRange(2, 5),
      maxLife: randomRange(2, 5),
      size: randomRange(2, 8),
    });
  }

  engine.balls = [];
}

function updateExplosion(engine: PhysicsEngine, dt: number) {
  for (const p of engine.explosionParticles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.98;
    p.vy *= 0.98;
    p.vy += 30 * dt; // slight gravity
    p.life -= dt;
  }
  engine.explosionParticles = engine.explosionParticles.filter(
    (p) => p.life > 0
  );
}

export { MAX_TRAIL_LENGTH, MAX_PARTICLES, BALL_RADIUS, GAP_DEG, RING_ROTATION_SPEED };
