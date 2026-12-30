in vec2 vUV;

uniform sampler2D uSource;
uniform vec2 uSimulationSize;
uniform float uTime;
uniform float uWetness;
uniform float uIntensity;
uniform float uSeed;
uniform sampler2D uNext;
uniform float uBlend;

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

// Each frame is computed directly from the source, so drying is a continuous
// motion: the flow offset and bleed radius shrink and pigment slides into place.
void main() {
    // Motion is measured on a 480px grid so it looks the same at any buffer resolution.
    vec2 texel = max(uSimulationSize.x, uSimulationSize.y) / 480.0 / uSimulationSize;
    vec2 field = vUV * vec2(8.0, 6.0);
    float localWetness = noise(field * 0.7 + 7.3);
    // A shared clock keeps the moving flow field from stretching into ripples.
    float t = mod(uTime * 0.75, 640.0);
    vec2 flow = vec2(
        noise(field + vec2(t, -t * 0.7)),
        noise(field + vec2(17.3 - t * 0.6, 8.1 + t))
    ) * 2.0 - 1.0;
    float mobility = uWetness * uIntensity * (0.45 + localWetness);
    vec2 point = vUV - flow * texel * 24.0 * mobility;
    vec2 radius = texel * 18.0 * mobility;
    float turn = noise(vUV * uSimulationSize * 0.12) * 6.2831853;
    // A new image's colours arrive as irregular blooms rather than a uniform fade.
    float front = noise(field * 1.3 + flow * 0.4 + 31.0);
    float arrived = smoothstep(front - 0.3, front + 0.3, uBlend * 1.6 - 0.3);

    vec3 sum = vec3(0.0);
    float total = 0.0;
    for (int i = 0; i < 24; i++) {
        float angle = float(i) * 2.3999632 + turn;
        vec2 offset = vec2(cos(angle), sin(angle)) * sqrt((float(i) + 0.5) / 24.0);
        vec2 tap = clamp(point + offset * radius, 0.0, 1.0);
        vec3 color = mix(texture2D(uSource, tap).rgb, texture2D(uNext, tap).rgb, arrived);
        // Darker pigment weighs more, so it bleeds into lighter areas.
        float weight = 1.3 - dot(color, vec3(0.2126, 0.7152, 0.0722));
        sum += color * weight;
        total += weight;
    }
    gl_FragColor = vec4(sum / total, 1.0);
}
