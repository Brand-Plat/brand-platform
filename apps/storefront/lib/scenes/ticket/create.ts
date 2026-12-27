import paperFrag from '@/shaders/ticket/paper.frag';
import paperVert from '@/shaders/ticket/paper.vert';

type PaperOptions = {
  paper: string;
  ink: string;
  grain: number;
};

const MIN_DENSITY = 2;
const MAX_PIXELS = 1920 * 1080 * 4;

const channels = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

function link(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, paperVert],
    [gl.FRAGMENT_SHADER, paperFrag],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

function preparePaper(gl: WebGL2RenderingContext, program: WebGLProgram, { paper, ink, grain }: PaperOptions) {
  // biome-ignore lint/correctness/useHookAtTopLevel: this is WebGL’s useProgram, not a React hook.
  gl.useProgram(program);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const uSize = at('uSize');
  const uDensity = at('uDensity');
  const uGrain = at('uGrain');
  const uTime = at('uTime');
  gl.uniform3fv(at('uPaper'), channels(paper));
  gl.uniform3fv(at('uInk'), channels(ink));
  return {
    setSize(width: number, height: number, density: number) {
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uSize, width, height);
      gl.uniform1f(uDensity, density);
      gl.uniform1f(uGrain, grain * density);
    },
    drawAt(time: number) {
      gl.uniform1f(uTime, time / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

function measure(entry: ResizeObserverEntry) {
  const { inlineSize, blockSize } = entry.contentBoxSize[0]!;
  const device = entry.devicePixelContentBoxSize?.[0];
  const dpr = window.devicePixelRatio;
  return {
    cssWidth: inlineSize,
    deviceWidth: device?.inlineSize ?? Math.round(inlineSize * dpr),
    deviceHeight: device?.blockSize ?? Math.round(blockSize * dpr),
  };
}

function fitCanvas(canvas: HTMLCanvasElement, deviceWidth: number, deviceHeight: number) {
  const finer = Math.max(1, MIN_DENSITY / Math.max(1, window.devicePixelRatio));
  const [w, h] = [deviceWidth * finer, deviceHeight * finer];
  const fit = Math.min(1, Math.sqrt(MAX_PIXELS / (w * h)));
  canvas.width = Math.round(w * fit);
  canvas.height = Math.round(h * fit);
}

/** Draws the paper on a canvas and keeps it moving. null where WebGL 2 isn't there: the ticket's plain colour shows instead. */
export function createPaper(canvas: HTMLCanvasElement, options: PaperOptions) {
  const gl = canvas.getContext('webgl2');
  const program = gl && link(gl);
  if (!gl || !program) return null;
  const paper = preparePaper(gl, program, options);

  let speed = 0;
  let time = 0;
  let last = 0;
  let frame = 0;
  let onScreen = true;

  const draw = () => paper.drawAt(time);
  const tick = (now: number) => {
    time += Math.max(0, now - last) * speed;
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  };
  const run = () => {
    cancelAnimationFrame(frame);
    if (!speed || !onScreen || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const sizes = new ResizeObserver(([entry]) => {
    const { cssWidth, deviceWidth, deviceHeight } = measure(entry!);
    if (!cssWidth || !deviceWidth || !deviceHeight) return;
    fitCanvas(canvas, deviceWidth, deviceHeight);
    paper.setSize(canvas.width, canvas.height, canvas.width / Math.round(cssWidth));
    draw();
  });
  sizes.observe(canvas);
  const sight = new IntersectionObserver(([entry]) => {
    onScreen = entry!.isIntersecting;
    run();
  });
  sight.observe(canvas);
  document.addEventListener('visibilitychange', run);

  return {
    setSpeed(next: number) {
      speed = next;
      run();
    },
    setTime(next: number) {
      time = next;
      draw();
    },
    dispose() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      sight.disconnect();
      document.removeEventListener('visibilitychange', run);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
