import { coverCrop } from '../visual-engine/watercolor/simulationSize';

const vertex = `
attribute vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
`;

// A sheet of glass with a thick bevel: flat in the middle, strongly refracting at the rim.
const fragment = `
precision highp float;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform float uMix;
uniform vec4 uFromCrop;
uniform vec4 uToCrop;
uniform vec4 uImageRect;
uniform vec2 uSize;
uniform float uScale;
uniform float uRadius;

vec3 backdrop(vec2 point) {
    vec2 uv = clamp((point - uImageRect.xy) / uImageRect.zw, 0.0, 1.0);
    return mix(texture2D(uFrom, uFromCrop.xy + uv * uFromCrop.zw).rgb,
               texture2D(uTo, uToCrop.xy + uv * uToCrop.zw).rgb, uMix);
}

void main() {
    vec2 point = vec2(gl_FragCoord.x, uSize.y * uScale - gl_FragCoord.y) / uScale;
    vec2 centered = point - uSize * 0.5;
    vec2 q = abs(centered) - uSize * 0.5 + uRadius;
    float inside = -(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius);
    float bevel = min(24.0, min(uSize.x, uSize.y) * 0.25);
    vec2 corner = max(abs(centered) - uSize * 0.5 + max(uRadius, bevel), 0.0);
    vec2 normal = sign(centered) * corner / max(length(corner), 0.001);
    float rim = pow(clamp(1.0 - inside / bevel, 0.0, 1.0), 1.5);
    vec2 bend = -normal * rim * rim * bevel * 2.0;
    bend += vec2(sin(point.y * 0.045), sin(point.x * 0.045)) * rim * 4.0;
    vec3 color = vec3(backdrop(point + bend * 1.1).r, backdrop(point + bend).g, backdrop(point + bend * 0.9).b);
    gl_FragColor = vec4(color, 1.0);
}
`;

export interface Glass {
  show(from: HTMLImageElement, to: HTMLImageElement | null, amount: number): void;
  destroy(): void;
}

/** Draws the unfiltered backdrop image inside a panel, refracted at its edges. */
export function createGlass(panel: HTMLElement, backdrop: HTMLElement): Glass | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;

  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Glass shader failed:', gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform1i(uniform('uFrom'), 0);
  gl.uniform1i(uniform('uTo'), 1);

  canvas.className = 'glass-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  const textures = new Map<HTMLImageElement, WebGLTexture>();
  const texture = (image: HTMLImageElement): WebGLTexture => {
    let result = textures.get(image);
    if (!result) {
      result = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, result);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      textures.set(image, result);
    }
    return result;
  };

  let state: { from: HTMLImageElement; to: HTMLImageElement; amount: number } | null = null;
  let drawn = '';
  let frame = 0;

  const draw = (): void => {
    frame = requestAnimationFrame(draw);
    if (!state) return;
    const bounds = panel.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= window.innerHeight || !bounds.width) return;
    const image = backdrop.getBoundingClientRect();
    const width = panel.clientWidth;
    const height = panel.clientHeight;
    const rect = [image.left - bounds.left - panel.clientLeft, image.top - bounds.top - panel.clientTop,
      image.width, image.height] as const;
    const { from, to, amount } = state;
    const key = [width, height, ...rect, from.src, to.src, amount].join();
    if (key === drawn) return;
    drawn = key;

    const scale = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    const fromTexture = texture(from);
    const toTexture = texture(to);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fromTexture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, toTexture);
    gl.uniform1f(uniform('uMix'), amount);
    gl.uniform4f(uniform('uFromCrop'), ...coverCrop(rect[2], rect[3], from.naturalWidth, from.naturalHeight));
    gl.uniform4f(uniform('uToCrop'), ...coverCrop(rect[2], rect[3], to.naturalWidth, to.naturalHeight));
    gl.uniform4f(uniform('uImageRect'), ...rect);
    gl.uniform2f(uniform('uSize'), width, height);
    gl.uniform1f(uniform('uScale'), canvas.height / height);
    gl.uniform1f(uniform('uRadius'), parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!canvas.isConnected) {
      panel.prepend(canvas);
      panel.classList.add('has-glass');
    }
  };

  const destroy = (): void => {
    cancelAnimationFrame(frame);
    state = null;
    canvas.remove();
    panel.classList.remove('has-glass');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frame);
    canvas.remove();
    panel.classList.remove('has-glass');
  });
  frame = requestAnimationFrame(draw);

  return {
    show(from, to, amount) {
      state = { from, to: to ?? from, amount: to ? amount : 0 };
    },
    destroy,
  };
}
