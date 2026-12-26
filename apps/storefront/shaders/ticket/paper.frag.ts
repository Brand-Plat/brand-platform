/**
 * The ticket's paper: light bent into slow ribbons, printed as fine speckles
 * of one ink on the paper's colour.
 */
export default `#version 300 es
precision highp float;

uniform vec2 uSize;     // the canvas, in its own pixels
uniform float uDensity; // canvas pixels per CSS pixel
uniform float uGrain;   // one speckle, in canvas pixels
uniform float uTime;    // seconds
uniform vec3 uPaper;
uniform vec3 uInk;

out vec4 colour;

// The same number between 0 and 1 for the same speckle, every time.
float chance(vec2 p) {
  p = fract(p * vec2(.3183099, .3678794)) + .1;
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}

// How bright the ribbons are at a point: a wave folded over itself five times.
float ribbons(vec2 p, float t) {
  for (float fold = 1.; fold < 6.; fold++) {
    p.x += .6 / fold * cos(fold * 2.5 * p.y + t);
    p.y += .6 / fold * cos(fold * 1.5 * p.x + t);
  }
  return smoothstep(.02, 1., .15 / max(.001, abs(sin(t - p.y - p.x))));
}

void main() {
  vec2 speckle = (floor((gl_FragCoord.xy - .5 * uSize) / uGrain) + .5) * uGrain;
  float light = ribbons((speckle / uDensity + .5) * .003, .5 * uTime);
  colour = vec4(mix(uPaper, uInk, step(chance(speckle), light)), 1.);
}`;
