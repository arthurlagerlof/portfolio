import type { StyleEngine, StyleTarget } from '../StyleEngine';
import { WatercolorSurface } from './WatercolorSurface';
import type { WatercolorConfig } from './types';

export class WatercolorStyle implements StyleEngine<WatercolorConfig> {
  private surface: WatercolorSurface | null = null;
  private config: WatercolorConfig | null = null;
  private target: StyleTarget | null = null;
  private observer: ResizeObserver | null = null;
  private frame = 0;
  private lastFrame = 0;
  private time = 0;
  private paused = false;
  private destroyed = false;

  async mount(target: StyleTarget, config: WatercolorConfig): Promise<void> {
    if (this.target) throw new Error('This style is already mounted.');
    if (!target.regions.length) throw new Error('Watercolor requires at least one region.');
    this.target = target;
    this.config = config;
    const surface = new WatercolorSurface(target.host, target.regions, target.fit);
    try {
      await surface.init();
      if (this.destroyed) {
        surface.destroy();
        return;
      }
      this.surface = surface;
      surface.canvas.addEventListener('webglcontextlost', this.onContextLost);
      this.observer = new ResizeObserver(this.onResize);
      this.observer.observe(target.host);
      target.regions.forEach((region) => this.observer?.observe(region));
      window.addEventListener('resize', this.onResize);
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      surface.resize();
      this.draw();
      this.schedule();
    } catch (error) {
      if (this.surface === surface) this.destroy();
      else surface.destroy();
      throw error;
    }
  }

  update(config: WatercolorConfig): void {
    const sameOriginal = this.config?.showOriginal && config.showOriginal && this.config.source === config.source;
    if (this.config && config.seed !== this.config.seed) this.time = 0;
    this.config = config;
    if (!sameOriginal && (!this.frame || !this.isAnimating() || document.hidden)) this.draw();
    if (!this.isAnimating()) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.lastFrame = 0;
    } else {
      this.schedule();
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.lastFrame = 0;
    if (paused) {
      const hadPendingFrame = this.frame !== 0;
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      if (hadPendingFrame) {
        try {
          this.draw();
        } catch (error) {
          this.fail(error);
        }
      }
    } else {
      this.schedule();
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.observer?.disconnect();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.surface?.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.surface?.destroy();
    this.surface = null;
  }

  private draw(): void {
    if (this.surface && this.config) this.surface.render(this.config, this.time);
  }

  private isAnimating(): boolean {
    return !!this.config && !this.config.showOriginal && this.config.animationSpeed > 0
      && this.config.diffusionSpeed > 0 && this.config.diffusionIntensity > 0 && this.config.wetness > 0;
  }

  private schedule(): void {
    if (!this.destroyed && !this.paused && this.isAnimating() && !document.hidden && this.surface && !this.frame) {
      this.frame = requestAnimationFrame(this.animate);
    }
  }

  private readonly animate = (now: number): void => {
    this.frame = 0;
    try {
      // Below two 60Hz frames, so timer jitter cannot cause uneven 50ms steps.
      if (this.lastFrame && now - this.lastFrame < 30) {
        this.schedule();
        return;
      }
      const elapsed = this.lastFrame ? Math.min((now - this.lastFrame) / 1000, 0.1) : 0;
      this.lastFrame = now;
      this.time += elapsed * (this.config?.animationSpeed ?? 0) * (this.config?.diffusionSpeed ?? 0);
      this.draw();
      this.schedule();
    } catch (error) {
      this.fail(error);
    }
  };

  private readonly onResize = (): void => {
    try {
      this.surface?.resize();
      this.draw();
    } catch (error) {
      this.fail(error);
    }
  };

  private readonly onVisibilityChange = (): void => {
    this.lastFrame = 0;
    if (document.hidden) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    } else {
      this.schedule();
    }
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    this.fail(new Error('The WebGL context was lost.'));
  };

  private fail(error: unknown): void {
    const target = this.target;
    this.destroy();
    target?.onError(error instanceof Error ? error : new Error(String(error)));
  }
}
