import { dryActivity, scrollActivity } from './scrollWetness.ts';

const REVEAL_MILLISECONDS = 1000;
const WETTING_SECONDS = 0.15;

export class ScrollWetnessController {
  private readonly listeners = new AbortController();
  private frame = 0;
  private lastFrame = 0;
  private lastScrollY = window.scrollY;
  private lastScrollTime = performance.now();
  private visible = false;
  private activity: number;
  private target = 0;
  private readonly onChange: (activity: number) => void;
  private paused: boolean;

  constructor(onChange: (activity: number) => void, paused: boolean) {
    this.onChange = onChange;
    this.paused = paused;
    this.activity = paused ? 0 : 1;
    window.addEventListener('scroll', this.onScroll, { passive: true, signal: this.listeners.signal });
    document.addEventListener('visibilitychange', this.onVisibilityChange, { signal: this.listeners.signal });
  }

  get value(): number {
    return this.activity;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.resetScroll();
    if (visible) this.schedule();
    else this.cancel();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.target = 0;
    this.resetScroll();
    if (paused) this.cancel();
    else this.schedule();
  }

  rewet(): void {
    if (this.paused) return;
    this.activity = 1;
    this.target = 0;
    // Drying starts after the fade-in, so the wet image is actually seen.
    this.lastFrame = performance.now() + REVEAL_MILLISECONDS;
    this.onChange(this.activity);
    this.schedule();
  }

  dry(): void {
    this.activity = 0;
    this.target = 0;
    this.cancel();
    this.onChange(this.activity);
  }

  destroy(): void {
    this.visible = false;
    this.cancel();
    this.listeners.abort();
  }

  private cancel(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.lastFrame = 0;
  }

  private resetScroll(): void {
    this.lastScrollY = window.scrollY;
    this.lastScrollTime = performance.now();
  }

  private schedule(): void {
    if (this.visible && !this.paused && !document.hidden && (this.activity > 0 || this.target > 0) && !this.frame) {
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    if (!this.visible || this.paused || document.hidden) return;
    if (!this.lastFrame) this.lastFrame = now;
    if (now - this.lastFrame >= 30) {
      const elapsed = (now - this.lastFrame) / 1000;
      if (this.target > this.activity) {
        this.activity += (this.target - this.activity) * (1 - Math.exp(-elapsed / WETTING_SECONDS));
        if (this.target - this.activity < 0.02) {
          this.activity = this.target;
          this.target = 0;
        }
      } else {
        this.target = 0;
        this.activity = dryActivity(this.activity, elapsed);
      }
      this.lastFrame = this.activity === 0 ? 0 : now;
      this.onChange(this.activity);
    }
    this.schedule();
  };

  private readonly onScroll = (): void => {
    const now = performance.now();
    const distance = window.scrollY - this.lastScrollY;
    const elapsed = Math.min(now - this.lastScrollTime, 100);
    this.lastScrollY = window.scrollY;
    this.lastScrollTime = now;
    if (!this.visible || this.paused || document.hidden || !distance) return;
    const wetting = scrollActivity(distance, elapsed);
    if (wetting > this.activity) this.target = Math.max(this.target, wetting);
    this.schedule();
  };

  private readonly onVisibilityChange = (): void => {
    this.resetScroll();
    if (document.hidden) this.cancel();
    else this.schedule();
  };
}
