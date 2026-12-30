import { Application, Container, GlProgram, Mesh, MeshGeometry, RenderTexture, Shader, Texture, UniformGroup } from 'pixi.js';
import vertex from './watercolor.vert.glsl?raw';
import sourceFragment from './source.frag.glsl?raw';
import diffusionFragment from './diffusion.frag.glsl?raw';
import watercolorFragment from './watercolor.frag.glsl?raw';
import { coverCrop, fitImage, simulationSize } from './simulationSize';
import type { WatercolorConfig } from './types';

/** An uploaded image and its prepared pigment, cropped to the painted area. */
class SourceSlot {
  image: HTMLImageElement | null = null;
  texture: Texture | null = null;
  url = '';
  needsPreparation = true;
  readonly crop = new Float32Array([0, 0, 1, 1]);
  readonly prepared = RenderTexture.create({ width: 1, height: 1, dynamic: true });

  load(image: HTMLImageElement): boolean {
    const url = image.currentSrc || image.src;
    if (this.image === image && this.url === url) return false;
    if (!image.complete || !image.naturalWidth || !image.naturalHeight) {
      throw new Error('The watercolor source image must be loaded before rendering.');
    }
    const previous = this.texture;
    this.texture = Texture.from(image, true);
    this.image = image;
    this.url = url;
    this.needsPreparation = true;
    previous?.destroy(true);
    return true;
  }

  destroy(): void {
    this.texture?.destroy(true);
    this.prepared.destroy(true);
  }
}

function displayUniforms() {
  return new UniformGroup({
    uCanvasSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uRect: { value: new Float32Array(4), type: 'vec4<f32>' },
    uOffscreen: { value: 0, type: 'f32' },
    uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uSimulationSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uColor1: { value: new Float32Array(3), type: 'vec3<f32>' },
    uColor2: { value: new Float32Array(3), type: 'vec3<f32>' },
    uColor3: { value: new Float32Array(3), type: 'vec3<f32>' },
    uWetness: { value: 0, type: 'f32' },
    uIntensity: { value: 0, type: 'f32' },
    uDensity: { value: 0, type: 'f32' },
    uEdge: { value: 0, type: 'f32' },
    uTexture: { value: 0, type: 'f32' },
    uSeed: { value: 0, type: 'f32' },
    uOriginal: { value: 0, type: 'f32' },
    uCrop: { value: new Float32Array([0, 0, 1, 1]), type: 'vec4<f32>' },
  });
}

function diffusionUniforms() {
  return new UniformGroup({
    uCanvasSize: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
    uRect: { value: new Float32Array([0, 0, 1, 1]), type: 'vec4<f32>' },
    uOffscreen: { value: 1, type: 'f32' },
    uSimulationSize: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
    uTime: { value: 0, type: 'f32' },
    uWetness: { value: 0, type: 'f32' },
    uIntensity: { value: 0, type: 'f32' },
    uSeed: { value: 0, type: 'f32' },
    uBlend: { value: 0, type: 'f32' },
  });
}

function sourceUniforms() {
  return new UniformGroup({
    uCanvasSize: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
    uRect: { value: new Float32Array([0, 0, 1, 1]), type: 'vec4<f32>' },
    uOffscreen: { value: 1, type: 'f32' },
    uSimulationSize: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
    uSeed: { value: 0, type: 'f32' },
    uCrop: { value: new Float32Array([0, 0, 1, 1]), type: 'vec4<f32>' },
  });
}

export class WatercolorSurface {
  private readonly app = new Application();
  private readonly geometry = new MeshGeometry({
    positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  private readonly displayProgram = new GlProgram({ vertex, fragment: watercolorFragment, preferredFragmentPrecision: 'highp' });
  private readonly diffusionProgram = new GlProgram({ vertex, fragment: diffusionFragment, preferredFragmentPrecision: 'highp' });
  private readonly sourceProgram = new GlProgram({ vertex, fragment: sourceFragment, preferredFragmentPrecision: 'highp' });
  private readonly sourceStage = new Container();
  private readonly simulationStage = new Container();
  private readonly sourceUniforms = sourceUniforms();
  private readonly simulationUniforms = diffusionUniforms();
  private readonly pigment = RenderTexture.create({ width: 1, height: 1, dynamic: true });
  private readonly simulationShader = new Shader({
    glProgram: this.diffusionProgram,
    resources: {
      diffusion: this.simulationUniforms,
      uSource: Texture.WHITE.source,
      uNext: Texture.WHITE.source,
    },
  });
  private readonly sourceShader = new Shader({
    glProgram: this.sourceProgram,
    resources: { source: this.sourceUniforms, uImage: Texture.WHITE.source },
  });
  private readonly displays: { uniforms: ReturnType<typeof displayUniforms>; shader: Shader }[] = [];
  private current = new SourceSlot();
  private incoming = new SourceSlot();
  private seed: number | null = null;
  private initialized = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly regions: readonly HTMLElement[],
    private readonly fit: 'contain' | 'cover' = 'contain',
  ) {}

  async init(): Promise<void> {
    await this.app.init({
      preference: ['webgl'],
      width: 1,
      height: 1,
      resolution: 1,
      autoDensity: true,
      autoStart: false,
      backgroundAlpha: 0,
      antialias: false,
      powerPreference: 'low-power',
    });
    this.initialized = true;
    this.sourceStage.addChild(new Mesh({ geometry: this.geometry, shader: this.sourceShader }));
    this.simulationStage.addChild(new Mesh({ geometry: this.geometry, shader: this.simulationShader }));

    for (const _region of this.regions) {
      const uniforms = displayUniforms();
      const shader = new Shader({
        glProgram: this.displayProgram,
        resources: { watercolor: uniforms, uSource: Texture.WHITE.source, uPigment: Texture.WHITE.source },
      });
      this.displays.push({ uniforms, shader });
      this.app.stage.addChild(new Mesh({ geometry: this.geometry, shader }));
    }

    this.app.canvas.className = 'watercolor-canvas';
    this.app.canvas.setAttribute('aria-hidden', 'true');
    this.host.prepend(this.app.canvas);
  }

  get canvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  resize(): void {
    const bounds = this.host.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    const resolution = Math.min(window.devicePixelRatio || 1, 1.25, Math.sqrt(1_600_000 / (width * height)));
    this.app.renderer.resize(width, height, resolution);

    const first = this.regions[0].getBoundingClientRect();
    const primary = this.current.image;
    const imageWidth = primary?.naturalWidth || first.width || 1;
    const imageHeight = primary?.naturalHeight || first.height || 1;
    // Covering images are cropped before painting, so only visible pixels are simulated.
    const paintedSize = (rect: DOMRect) => this.fit === 'cover'
      ? { x: 0, y: 0, width: rect.width, height: rect.height }
      : fitImage(rect.width, rect.height, imageWidth, imageHeight);
    const painted = paintedSize(first);
    const [simWidth, simHeight] = simulationSize(painted.width, painted.height);
    if (this.pigment.width !== simWidth || this.pigment.height !== simHeight) {
      this.current.prepared.resize(simWidth, simHeight);
      this.incoming.prepared.resize(simWidth, simHeight);
      this.pigment.resize(simWidth, simHeight);
    }
    for (const slot of [this.current, this.incoming]) {
      if (!slot.image) continue;
      slot.crop.set(coverCrop(painted.width, painted.height, slot.image.naturalWidth, slot.image.naturalHeight));
      slot.needsPreparation = true;
    }
    this.simulationUniforms.uniforms.uSimulationSize.set([simWidth, simHeight]);
    this.sourceUniforms.uniforms.uSimulationSize.set([simWidth, simHeight]);

    this.regions.forEach((region, index) => {
      const rect = region.getBoundingClientRect();
      const fit = paintedSize(rect);
      const uniforms = this.displays[index].uniforms.uniforms;
      uniforms.uCanvasSize.set([width, height]);
      uniforms.uRect.set([rect.left - bounds.left + fit.x, rect.top - bounds.top + fit.y, fit.width, fit.height]);
      uniforms.uSize.set([fit.width, fit.height]);
      uniforms.uSimulationSize.set([simWidth, simHeight]);
      uniforms.uCrop.set(this.current.crop);
    });
  }

  render(config: WatercolorConfig, time: number): void {
    this.prepare(config);
    if (!config.showOriginal) this.diffuse(config, time);

    for (const { uniforms: group, shader } of this.displays) {
      const uniforms = group.uniforms;
      uniforms.uColor1.set(config.palette[0]);
      uniforms.uColor2.set(config.palette[1]);
      uniforms.uColor3.set(config.palette[2]);
      uniforms.uWetness = config.wetness;
      uniforms.uIntensity = config.diffusionIntensity;
      uniforms.uDensity = config.pigmentDensity;
      uniforms.uEdge = config.edgeAccumulation;
      uniforms.uTexture = config.textureIntensity;
      uniforms.uSeed = ((config.seed % 997) + 997) % 997;
      uniforms.uOriginal = config.showOriginal ? 1 : 0;
      shader.resources.uPigment = this.pigment.source;
      shader.resources.uSource = this.current.texture!.source;
    }
    this.app.render();
  }

  private prepare(config: WatercolorConfig): void {
    if (this.seed !== config.seed) {
      this.seed = config.seed;
      this.current.needsPreparation = true;
      this.incoming.needsPreparation = true;
    }
    const next = config.transition?.source;
    // A finished transition hands its already prepared image over, avoiding a hitch.
    const promoted = this.incoming.image === config.source && this.current.image !== config.source;
    if (promoted) [this.current, this.incoming] = [this.incoming, this.current];
    if (this.current.load(config.source) || promoted) this.resize();
    if (next && this.incoming.load(next)) this.resize();

    for (const slot of next ? [this.current, this.incoming] : [this.current]) {
      if (!slot.needsPreparation) continue;
      this.sourceUniforms.uniforms.uSeed = ((config.seed % 997) + 997) % 997;
      this.sourceUniforms.uniforms.uCrop.set(slot.crop);
      this.sourceShader.resources.uImage = slot.texture!.source;
      this.app.renderer.render({ container: this.sourceStage, target: slot.prepared, clear: true });
      slot.needsPreparation = false;
    }
  }

  private diffuse(config: WatercolorConfig, time: number): void {
    const uniforms = this.simulationUniforms.uniforms;
    uniforms.uTime = time;
    uniforms.uWetness = config.wetness;
    uniforms.uIntensity = config.diffusionIntensity;
    uniforms.uSeed = ((config.seed % 997) + 997) % 997;
    uniforms.uBlend = config.transition?.amount ?? 0;
    this.simulationShader.resources.uSource = this.current.prepared.source;
    this.simulationShader.resources.uNext = (config.transition ? this.incoming : this.current).prepared.source;
    this.app.renderer.render({ container: this.simulationStage, target: this.pigment, clear: true });
  }

  destroy(): void {
    if (this.initialized) {
      this.app.destroy({ removeView: true }, { children: true });
      this.initialized = false;
    }
    this.simulationStage.destroy({ children: true });
    this.sourceStage.destroy({ children: true });
    this.simulationShader.destroy();
    this.sourceShader.destroy();
    this.displays.forEach(({ shader }) => shader.destroy());
    this.current.destroy();
    this.incoming.destroy();
    this.pigment.destroy(true);
    this.geometry.destroy();
    this.diffusionProgram.destroy();
    this.sourceProgram.destroy();
    this.displayProgram.destroy();
  }
}
