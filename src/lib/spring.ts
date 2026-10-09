// Springs for anything a finger can move. Described the way Apple does: a damping ratio (1 = no
// overshoot, lower = bouncier) and a response in seconds (lower = snappier). A spring always starts
// from where the thing is on screen right now and keeps its current speed, so it can be grabbed and
// redirected at any moment.

export interface SpringOptions {
  damping?: number;
  response?: number;
}

/** Where a flick would come to rest, like scrolling slowing down (rate 0.998 = normal scroll feel). */
export function project(velocity: number, rate = 0.998): number {
  return ((velocity / 1000) * rate) / (1 - rate);
}

/** Past a limit, follow the finger less and less, so the edge feels soft instead of frozen. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/** Release speed (px/s) from the last ~100 ms of pointer positions. */
export class VelocityTracker {
  private samples: { t: number; v: number }[] = [];
  add(value: number, t = performance.now()) {
    this.samples.push({ t, v: value });
    while (this.samples.length > 2 && t - this.samples[0].t > 100) this.samples.shift();
  }
  velocity(): number {
    const s = this.samples;
    if (s.length < 2) return 0;
    const a = s[0];
    const b = s[s.length - 1];
    const dt = (b.t - a.t) / 1000;
    return dt > 0 ? (b.v - a.v) / dt : 0;
  }
  reset() {
    this.samples = [];
  }
}

/** The phone asks for less motion, or the rider switched it on in Settings. */
export const reducedMotion = () =>
  typeof window !== "undefined" && (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-motion"));

/**
 * One animated number. `to()` re-targets from the current value and velocity (no jumps, no
 * "brick wall" when reversing); `stop()` freezes it where it is, ready for a finger to take over.
 */
export class Spring {
  value: number;
  velocity = 0;
  private goal: number;
  private raf = 0;
  private last = 0;
  private k = 0;
  private c = 0;

  constructor(
    initial: number,
    private onUpdate: (v: number) => void,
    private onRest?: (v: number) => void,
  ) {
    this.value = initial;
    this.goal = initial;
  }

  get moving() {
    return this.raf !== 0;
  }

  /** Where it is heading (or resting). */
  get target() {
    return this.goal;
  }

  /** Jump without animating (dragging 1:1, or reduced motion). */
  set(v: number) {
    this.stop();
    this.value = v;
    this.goal = v;
    this.velocity = 0;
    this.onUpdate(v);
  }

  to(target: number, { damping = 1, response = 0.4 }: SpringOptions = {}, velocity?: number) {
    this.goal = target;
    if (velocity !== undefined) this.velocity = velocity;
    const w = (2 * Math.PI) / response;
    this.k = w * w; // stiffness for a mass of 1
    this.c = 2 * damping * w; // damping coefficient
    if (reducedMotion()) {
      this.set(target);
      this.onRest?.(target);
      return;
    }
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.step);
    }
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private step = (now: number) => {
    // small fixed steps keep the motion stable even when a frame arrives late
    let dt = Math.min(0.064, (now - this.last) / 1000);
    this.last = now;
    while (dt > 0) {
      const h = Math.min(dt, 1 / 240);
      const force = -this.k * (this.value - this.goal) - this.c * this.velocity;
      this.velocity += force * h;
      this.value += this.velocity * h;
      dt -= h;
    }
    if (Math.abs(this.value - this.goal) < 0.5 && Math.abs(this.velocity) < 5) {
      this.value = this.goal;
      this.velocity = 0;
      this.raf = 0;
      this.onUpdate(this.value);
      this.onRest?.(this.value);
      return;
    }
    this.onUpdate(this.value);
    this.raf = requestAnimationFrame(this.step);
  };
}
