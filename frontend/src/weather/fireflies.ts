import { Basic, type Air, type Ctx, type Paint, type Pointer } from './scene';

export class Fireflies extends Basic {
  protected settle(_first: boolean): void {}

  still(): void { this.lift = this.going ? 0 : 1; }

  step(dt: number, _pointer: Pointer, _air: Air): void { this.breathe(dt); }

  paintBack(_ctx: Ctx, _paint: Paint): void {}

  paintFront(_ctx: Ctx, _paint: Paint): void {}
}
