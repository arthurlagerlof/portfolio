in vec2 vUV;

uniform sampler2D uSource;
uniform sampler2D uPigment;
uniform vec2 uSize;
uniform vec2 uSimulationSize;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uWetness;
uniform float uIntensity;
uniform float uDensity;
uniform float uEdge;
uniform float uTexture;
uniform float uSeed;
uniform float uOriginal;
uniform vec4 uCrop;

float hash(vec2 p) {
    p = mod(p, 64.0);
    return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed * 0.1) * 437.585);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float luminance(vec3 color) {
    return dot(color, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
    vec3 original = texture2D(uSource, uCrop.xy + vUV * uCrop.zw).rgb;
    if (uOriginal > 0.5) {
        gl_FragColor = vec4(original, 1.0);
        return;
    }

    vec2 texel = 1.0 / uSimulationSize;
    vec3 pigment = texture2D(uPigment, vUV).rgb;
    float moisture = clamp(uWetness * (0.35 + uIntensity * 0.9), 0.0, 1.0);
    vec2 radius = texel * 2.0;
    vec3 left = texture2D(uPigment, vUV - vec2(radius.x, 0.0)).rgb;
    vec3 right = texture2D(uPigment, vUV + vec2(radius.x, 0.0)).rgb;
    vec3 up = texture2D(uPigment, vUV - vec2(0.0, radius.y)).rgb;
    vec3 down = texture2D(uPigment, vUV + vec2(0.0, radius.y)).rgb;
    float boundary = clamp(length(vec2(luminance(right - left), luminance(down - up))) * 2.2, 0.0, 1.0);

    vec3 wash = (left + right + up + down + pigment * 2.0) / 6.0;
    vec3 paint = clamp(pigment + (pigment - wash) * (1.0 - moisture) * 0.65, 0.0, 1.0);
    float mottling = noise(vUV * uSize * 0.045 + uSeed * 0.01);
    vec3 levels = clamp(paint + (mottling - 0.5) * 0.035, 0.0, 1.0) * 5.0;
    vec3 bands = (floor(levels) + smoothstep(0.2, 0.8, fract(levels))) / 5.0;
    paint = mix(paint, bands, 0.2 + moisture * 0.45);
    float light = luminance(paint);
    vec3 tint = mix(uColor1, uColor2, smoothstep(0.2, 0.8, light));
    tint = mix(tint, uColor3, smoothstep(0.65, 1.0, light) * 0.5);
    paint *= mix(vec3(1.0), 0.82 + tint * 0.30, 0.35);

    float granulation = noise(vUV * uSize * 0.32);
    float fiber = noise(vUV * uSize * vec2(0.07, 0.2));
    float rim = boundary * (0.55 + 0.45 * mottling);
    paint *= 1.0 - rim * uEdge * (0.28 + 0.2 * uWetness);
    paint *= 1.0 - (1.0 - light) * (0.5 - mottling) * uDensity * 0.16;
    vec3 paper = vec3(0.98, 0.965, 0.925);
    paint = mix(paint, paper, 0.02 + uWetness * 0.12 + (1.0 - uDensity) * 0.12 + (1.0 - mottling) * 0.04);
    paint += ((granulation - 0.5) * 0.075 + (fiber - 0.5) * 0.035) * uTexture * (0.6 + 0.4 * moisture);
    gl_FragColor = vec4(clamp(paint, 0.0, 1.0), 1.0);
}
