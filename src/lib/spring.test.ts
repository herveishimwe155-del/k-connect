import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Spring, VelocityTracker, project, rubberband } from "./spring.ts";

describe("flick maths", () => {
  it("projects a flick forward like scroll deceleration", () => {
    expect(project(0)).toBe(0);
    expect(project(1000)).toBeCloseTo(499, 0); // 1000 px/s travels about 500 px more
    expect(project(-1000)).toBeCloseTo(-499, 0);
  });

  it("resists more the further past the edge", () => {
    const a = rubberband(50, 800);
    const b = rubberband(400, 800);
    expect(a).toBeLessThan(50);
    expect(b).toBeLessThan(400);
    expect(b / 400).toBeLessThan(a / 50);
    expect(rubberband(-50, 800)).toBeCloseTo(-a);
  });

  it("measures release speed from recent movement only", () => {
    const v = new VelocityTracker();
    v.add(0, 0);
    v.add(100, 500); // old, slow
    v.add(110, 550);
    v.add(130, 570);
    expect(v.velocity()).toBeCloseTo(((130 - 100) / 70) * 1000, 0);
  });
});

describe("Spring", () => {
  let now = 0;
  const frames: FrameRequestCallback[] = [];
  beforeEach(() => {
    now = 0;
    frames.length = 0;
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal("document", { documentElement: { classList: { contains: () => false } } });
    vi.stubGlobal("performance", { now: () => now });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
  });
  afterEach(() => vi.unstubAllGlobals());
  const run = (ms: number) => {
    for (let t = 0; t < ms && frames.length; t += 16) {
      now += 16;
      frames.shift()!(now);
    }
  };

  it("settles on the target without overshoot when critically damped", () => {
    const seen: number[] = [];
    const s = new Spring(0, (v) => seen.push(v));
    s.to(100, { damping: 1, response: 0.4 });
    run(2000);
    expect(s.value).toBe(100);
    expect(Math.max(...seen)).toBeLessThanOrEqual(100.5);
  });

  it("overshoots a little when bouncy", () => {
    const seen: number[] = [];
    const s = new Spring(0, (v) => seen.push(v));
    s.to(100, { damping: 0.6, response: 0.3 });
    run(2000);
    expect(Math.max(...seen)).toBeGreaterThan(101);
    expect(s.value).toBe(100);
  });

  it("re-targets from where it is, keeping its speed", () => {
    const s = new Spring(0, () => {});
    s.to(100, { damping: 1, response: 0.4 });
    run(100);
    const mid = s.value;
    const speed = s.velocity;
    expect(mid).toBeGreaterThan(0);
    s.to(0, { damping: 1, response: 0.4 });
    expect(s.value).toBe(mid);
    expect(s.velocity).toBe(speed);
    run(2000);
    expect(s.value).toBe(0);
  });
});
