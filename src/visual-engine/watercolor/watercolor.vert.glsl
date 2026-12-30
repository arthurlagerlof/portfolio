in vec2 aPosition;
in vec2 aUV;

uniform vec2 uCanvasSize;
uniform vec4 uRect;
uniform float uOffscreen;

out vec2 vUV;

void main() {
    vec2 position = (uRect.xy + aPosition * uRect.zw) / uCanvasSize;
    float y = mix(1.0 - position.y * 2.0, position.y * 2.0 - 1.0, uOffscreen);
    gl_Position = vec4(position.x * 2.0 - 1.0, y, 0.0, 1.0);
    vUV = aUV;
}
