import type { Level } from './choice';

export type Ctx = CanvasRenderingContext2D;

export interface Box { left: number; right: number; top: number; bottom: number }

export interface Stage {
  width: number;
  height: number;
  roof: Box;
  empty: boolean;
  chip: boolean;
}

export interface Paint {
  snow: string;
  shade: string;
  edge: string;
  flake: string;
  rain: string;
  water: string;
  deep: string;
  grain: CanvasPattern[];
}

export interface Pointer {
  inside: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  path: Array<{ x: number; y: number }>;
}

export interface Force { count: number; speed: number; wind: number; build: number; deep: number }

export const FORCE: Record<Level, Force> = {
  light: { count: 0.42, speed: 0.82, wind: 0.5, build: 0.45, deep: 0.62 },
  steady: { count: 1, speed: 1, wind: 1, build: 1, deep: 1 },
  heavy: { count: 1.9, speed: 1.22, wind: 2, build: 2, deep: 1.16 },
  storm: { count: 3.1, speed: 1.6, wind: 5.5, build: 3.6, deep: 1.32 },
};

export interface Scene {
  readonly gone: boolean;
  tune(force: Force): void;
  place(stage: Stage): void;
  still(): void;
  step(dt: number, pointer: Pointer): void;
  leave(): void;
  thin(): void;
  frontDue(dt: number): boolean;
  paintBack(ctx: Ctx, paint: Paint): void;
  paintFront(ctx: Ctx, paint: Paint): void;
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export const TAU = Math.PI * 2;
