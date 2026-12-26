type Piece = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  round: boolean;
  color: string;
  angle: number;
  spin: number;
  flip: number;
  flipping: number;
  sway: number;
};

const GRAVITY = 620;
const DRAG = 2.2;
const AREA = 2300;
const MOST = 240;
const LONGEST = 6;

const between = (low: number, high: number) => low + Math.random() * (high - low);

function makePieces(width: number, height: number, colors: string[]): Piece[] {
  const count = Math.min(MOST, Math.round((width * height) / AREA));
  return Array.from({ length: count }, (_, i) => {
    const left = i % 2 === 0;
    const speed = between(0.35, 1.15);
    return {
      x: left ? -8 : width + 8,
      y: height * between(0.86, 1),
      vx: (left ? 1 : -1) * speed * between(0.35, 1) * (width * 1.25 + 120),
      vy: -speed * between(0.75, 1) * (height * 2.6 + 420),
      size: between(8, 15),
      round: Math.random() < 0.3,
      color: colors[Math.floor(Math.random() * colors.length)]!,
      angle: between(0, Math.PI * 2),
      spin: between(-5, 5),
      flip: between(0, Math.PI * 2),
      flipping: between(5, 11),
      sway: between(12, 38),
    };
  });
}

function movePiece(p: Piece, step: number, slow: number) {
  p.vx *= slow;
  p.vy = p.vy * slow + GRAVITY * step;
  p.flip += p.flipping * step;
  p.angle += p.spin * step;
  p.x += (p.vx + Math.sin(p.flip * 0.5) * p.sway) * step;
  p.y += p.vy * step;
}

function drawPiece(ink: CanvasRenderingContext2D, p: Piece) {
  ink.save();
  ink.translate(p.x, p.y);
  ink.rotate(p.angle);
  ink.scale(1, Math.cos(p.flip));
  ink.fillStyle = p.color;
  ink.beginPath();
  if (p.round) ink.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
  else ink.roundRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6, 1.5);
  ink.fill();
  ink.restore();
}

export function popConfetti(canvas: HTMLCanvasElement, { colors, delay = 0 }: { colors: string[]; delay?: number }) {
  const ink = canvas.getContext('2d');
  let frame = 0;
  let timer = 0;

  const start = () => {
    if (!ink) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const density = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);

    let pieces = makePieces(width, height, colors);
    let last = performance.now();
    const began = last;
    const draw = (now: number) => {
      const step = Math.min(0.04, (now - last) / 1000);
      last = now;
      ink.setTransform(density, 0, 0, density, 0, 0);
      ink.clearRect(0, 0, width, height);
      const slow = Math.exp(-DRAG * step);
      for (const p of pieces) {
        movePiece(p, step, slow);
        drawPiece(ink, p);
      }
      pieces = pieces.filter((p) => p.vy < 0 || p.y < height + 20);
      if (pieces.length && now - began < LONGEST * 1000) frame = requestAnimationFrame(draw);
      else ink.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(draw);
  };

  timer = window.setTimeout(start, delay);
  return {
    dispose() {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    },
  };
}
