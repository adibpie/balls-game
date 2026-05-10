export interface Vec2 {
  x: number;
  y: number;
}

export interface Ball {
  id: number;
  pos: Vec2;
  vel: Vec2;
  radius: number;
  color: string;
  glowColor: string;
  trail: Vec2[];
  escaped: boolean;
  spawnTime: number;
  rotation: number;
}

export interface SimulationState {
  balls: Ball[];
  ringAngle: number;
  gapAngleDeg: number;
  ringRadius: number;
  centerX: number;
  centerY: number;
  ballCount: number;
  escapedCount: number;
  phase: SimPhase;
  exploded: boolean;
}

export type SimPhase =
  | "single"
  | "early"
  | "crowded"
  | "chaos"
  | "climax"
  | "exploded";

export interface ExplosionParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
}
