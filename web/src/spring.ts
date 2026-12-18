// A tiny spring in Apple's terms: a damping ratio (1 settles with no overshoot,
// below 1 bounces) and a response in seconds (lower is snappier). It always
// moves from where the value is now, carrying its velocity, so it can be
// retargeted or grabbed mid-flight without a jump.

export interface Spring {
  readonly value: number;
  readonly moving: boolean;
  set(val: number): void;
  to(target: number, opts?: { damping?: number; response?: number; velocity?: number }, then?: () => void): void;
  stop(): void;
}

export function spring(onUpdate: (x: number, moving: boolean) => void, { eps = 0.5 } = {}): Spring {
  let x = 0, v = 0, to = 0, k = 0, c = 0, raf = 0, last = 0, done: (() => void) | null = null;
  const halt = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  const step = (now: number) => {
    const dt = Math.min(0.064, (now - last) / 1000); last = now;
    // Small fixed sub-steps keep a stiff spring stable at any frame rate.
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) { v += (-k * (x - to) - c * v) * h; x += v * h; }
    if (Math.abs(x - to) < eps && Math.abs(v) < eps * 10) {
      x = to; v = 0; raf = 0; onUpdate(x, false);
      const d = done; done = null; if (d) d();
      return;
    }
    onUpdate(x, true);
    raf = requestAnimationFrame(step);
  };
  return {
    get value() { return x; },
    get moving() { return !!raf; },
    // Jump straight to a value: for 1:1 tracking under a finger.
    set(val: number) { halt(); done = null; x = to = val; v = 0; onUpdate(x, false); },
    // Spring to a target. `velocity` (units per second) hands off a gesture's speed.
    to(target: number, { damping = 1, response = 0.4, velocity }: { damping?: number; response?: number; velocity?: number } = {}, then?: () => void) {
      const w = (2 * Math.PI) / response;
      k = w * w; c = 2 * damping * w;
      to = target; done = then || null;
      if (velocity != null) v = velocity;
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); onUpdate(x, true); }
    },
    stop() { halt(); done = null; to = x; v = 0; },
  };
}

// Where a flick would come to rest, the way iOS scroll views project it.
export const project = (velocity: number, rate = 0.998): number => (velocity / 1000) * rate / (1 - rate);

// Past a boundary the element follows less and less, never stopping hard.
export const rubberband = (over: number, dim: number, k = 0.55): number => (over * dim * k) / (dim + k * Math.abs(over));

export const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
