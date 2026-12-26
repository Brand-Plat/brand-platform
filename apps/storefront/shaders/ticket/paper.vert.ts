/** Covers the canvas with one triangle; the paper is drawn pixel by pixel in paper.frag. */
export default `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2. - 1., 0., 1.);
}`;
