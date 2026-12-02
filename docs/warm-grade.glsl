// Import from Settings > Graphics > Custom grading shader.
// GLSL ES 1.00 contract; uScene and uTime are supplied by the game.
vec4 shade(vec2 uv, vec4 color) {
  vec3 warm = color.rgb * vec3(1.045, 1.015, 0.95);
  float vignette = 1.0 - 0.12 * smoothstep(0.28, 0.75, distance(uv, vec2(0.5)));
  return vec4(clamp(warm * vignette, 0.0, 1.0), color.a);
}
