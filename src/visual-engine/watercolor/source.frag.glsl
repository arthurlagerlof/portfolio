in vec2 vUV;

uniform sampler2D uImage;
uniform vec4 uCrop;
uniform vec2 uSimulationSize;
uniform float uSeed;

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

vec3 image(vec2 uv) {
    return texture2D(uImage, uCrop.xy + clamp(uv, 0.0, 1.0) * uCrop.zw).rgb;
}

vec4 quadrant(vec2 uv, vec2 direction, vec2 radius, vec3 center) {
    vec3 a = image(uv + vec2(direction.x * radius.x, 0.0));
    vec3 b = image(uv + vec2(0.0, direction.y * radius.y));
    vec3 c = image(uv + direction * radius);
    vec3 mean = (center + a + b + c) * 0.25;
    vec3 variance = (center * center + a * a + b * b + c * c) * 0.25 - mean * mean;
    return vec4(mean, dot(variance, vec3(1.0)));
}

void main() {
    vec2 texel = 1.0 / uSimulationSize;
    vec2 field = vUV * uSimulationSize * 0.045;
    vec2 irregularity = vec2(noise(field + 3.1), noise(field + 19.7)) - 0.5;
    vec2 point = clamp(vUV + irregularity * texel * 3.0, 0.0, 1.0);
    vec3 center = image(point);
    vec2 radius = texel * (3.5 + noise(field + 8.3));
    vec4 best = quadrant(point, vec2(1.0, 1.0), radius, center);
    vec4 candidate = quadrant(point, vec2(-1.0, 1.0), radius, center);
    if (candidate.a < best.a) best = candidate;
    candidate = quadrant(point, vec2(1.0, -1.0), radius, center);
    if (candidate.a < best.a) best = candidate;
    candidate = quadrant(point, vec2(-1.0, -1.0), radius, center);
    if (candidate.a < best.a) best = candidate;
    gl_FragColor = vec4(mix(center, best.rgb, 0.88), 1.0);
}
