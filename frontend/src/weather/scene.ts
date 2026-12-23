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
  ink(token: string): string;
}

export interface Pointer {
  inside: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  path: Array<{ x: number; y: number }>;
}

export interface Air { wind: number; clear: number }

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
  step(dt: number, pointer: Pointer, air: Air): void;
  leave(): void;
  thin(): void;
  frontDue(dt: number): boolean;
  paintBack(ctx: Ctx, paint: Paint): void;
  paintFront(ctx: Ctx, paint: Paint): void;
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export const TAU = Math.PI * 2;

const HUSHED = 0.76;

export abstract class Basic implements Scene {
  protected stage!: Stage;
  protected force: Force = FORCE.steady;
  protected clock = Math.random() * 100;
  protected lift = 0;
  protected going = false;
  protected share = 1;
  private marked = true;

  get gone(): boolean { return this.going && this.lift <= 0; }

  protected abstract settle(first: boolean): void;
  abstract still(): void;
  abstract step(dt: number, pointer: Pointer, air: Air): void;
  abstract paintBack(ctx: Ctx, paint: Paint): void;
  abstract paintFront(ctx: Ctx, paint: Paint): void;

  place(stage: Stage): void {
    const first = !this.stage;
    this.stage = stage;
    this.settle(first);
  }

  tune(force: Force): void {
    if (force === this.force) return;
    this.force = force;
    if (this.stage) this.settle(false);
  }

  thin(): void {
    this.share = 0.55;
    if (this.stage) this.settle(false);
  }

  leave(): void { this.going = true; }

  frontDue(_dt: number): boolean { return true; }

  protected beside(x: number, reach = 0): number {
    const { empty, roof } = this.stage;
    if (empty) return 1;
    const inside = Math.min(x + reach - roof.left, roof.right - x + reach);
    return 1 - HUSHED * clamp(inside / 46, 0, 1);
  }

  protected onlyWhile(now: boolean): boolean {
    const due = now || this.marked || this.lift < 1;
    this.marked = now;
    return due;
  }

  protected breathe(dt: number, arrive = 0.9, part = 1.3): void {
    this.clock += dt;
    this.lift = clamp(this.lift + (this.going ? -dt / part : dt / arrive), 0, 1);
  }
}
