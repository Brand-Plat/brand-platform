// Draws the QR code of the app's page into apps/storefront/public/app-qr.svg. Run it again
// once the shop has its real address:
//
//   node scripts/app-qr.mts https://www.brand.example/p/our-app/
//
// A version 3 code with medium error correction: 29 modules wide, up to 42 letters.
import { writeFileSync } from 'node:fs';

const SIZE = 29;
const DATA = 44;
const CHECK = 26;
const ALIGN = 22;
const QUIET = 2;

const url = process.argv[2] ?? 'https://www.brand.example/p/our-app/';
const bytes = new TextEncoder().encode(url);
if (bytes.length > 42) throw new Error('The address is too long for this code: use 42 letters or fewer.');

const bits: number[] = [];
const put = (value: number, length: number) => {
  for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1);
};
put(4, 4);
put(bytes.length, 8);
for (const b of bytes) put(b, 8);
put(0, 4);
const words = Array.from({ length: Math.ceil(bits.length / 8) }, (_, i) =>
  Number.parseInt(
    bits
      .slice(i * 8, i * 8 + 8)
      .join('')
      .padEnd(8, '0'),
    2,
  ),
);
for (let i = 0; words.length < DATA; i++) words.push(i % 2 ? 0x11 : 0xec);

const EXP: number[] = [1];
for (let i = 1; i < 255; i++) EXP[i] = (EXP[i - 1] << 1) ^ (EXP[i - 1] & 128 ? 0x11d : 0);
const LOG = new Map(EXP.map((v, i) => [v, i]));
const times = (a: number, b: number) => (a && b ? EXP[(LOG.get(a)! + LOG.get(b)!) % 255] : 0);
let generator = [1];
for (let i = 0; i < CHECK; i++) {
  const next = [...generator, 0];
  for (const [j, g] of generator.entries()) next[j + 1] ^= times(g, EXP[i]);
  generator = next;
}
const rest = [...words, ...Array<number>(CHECK).fill(0)];
for (let i = 0; i < DATA; i++) {
  const lead = rest[i];
  for (const [j, g] of generator.entries()) rest[i + j] ^= times(g, lead);
}
const stream = [...words, ...rest.slice(DATA)].flatMap((w) => Array.from({ length: 8 }, (_, i) => (w >> (7 - i)) & 1));

const fixed: (number | null)[][] = Array.from({ length: SIZE }, () => Array<number | null>(SIZE).fill(null));
const square = (row: number, col: number, reach: number, light: number[]) => {
  for (let r = -reach; r <= reach; r++)
    for (let c = -reach; c <= reach; c++)
      if (fixed[row + r]?.[col + c] !== undefined)
        fixed[row + r][col + c] = light.includes(Math.max(Math.abs(r), Math.abs(c))) ? 0 : 1;
};
square(3, 3, 4, [2, 4]);
square(3, SIZE - 4, 4, [2, 4]);
square(SIZE - 4, 3, 4, [2, 4]);
square(ALIGN, ALIGN, 2, [1]);
for (let i = 8; i < SIZE - 8; i++) fixed[6][i] = fixed[i][6] = i % 2 ? 0 : 1;
fixed[SIZE - 8][8] = 1;
const FORMAT_A = [
  [8, 0],
  [8, 1],
  [8, 2],
  [8, 3],
  [8, 4],
  [8, 5],
  [8, 7],
  [8, 8],
  [7, 8],
  [5, 8],
  [4, 8],
  [3, 8],
  [2, 8],
  [1, 8],
  [0, 8],
];
const FORMAT_B = Array.from({ length: 15 }, (_, i) => (i < 7 ? [SIZE - 1 - i, 8] : [8, SIZE - 15 + i]));
for (const [r, c] of [...FORMAT_A, ...FORMAT_B]) fixed[r][c] = 0;

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function* fillOrder(): Generator<[row: number, col: number]> {
  let up = true;
  for (let right = SIZE - 1; right > 0; right -= 2) {
    if (right === 6) right--;
    for (let i = 0; i < SIZE; i++) {
      const row = up ? SIZE - 1 - i : i;
      yield [row, right];
      yield [row, right - 1];
    }
    up = !up;
  }
}

function draw(mask: number): number[][] {
  const grid = fixed.map((row) => [...row]);
  let at = 0;
  for (const [row, col] of fillOrder())
    if (grid[row][col] === null) grid[row][col] = (stream[at++] ?? 0) ^ Number(MASKS[mask](row, col));
  let check = mask << 10;
  for (let i = 14; i >= 10; i--) if (check & (1 << i)) check ^= 0x537 << (i - 10);
  const format = ((mask << 10) | check) ^ 0x5412;
  for (const cells of [FORMAT_A, FORMAT_B])
    for (const [i, [r, c]] of cells.entries()) grid[r][c] = (format >> (14 - i)) & 1;
  return grid as number[][];
}

function penalty(grid: number[][]): number {
  const lines = [...grid, ...grid.map((_, c) => grid.map((row) => row[c]))].map((l) => l.join(''));
  let sum = 0;
  for (const line of lines) {
    for (const run of line.match(/0{5,}|1{5,}/g) ?? []) sum += run.length - 2;
    sum += 40 * (line.match(/(?=10111010000|00001011101)/g) ?? []).length;
  }
  for (let r = 1; r < SIZE; r++)
    for (let c = 1; c < SIZE; c++)
      if (new Set([grid[r][c], grid[r - 1][c], grid[r][c - 1], grid[r - 1][c - 1]]).size === 1) sum += 3;
  const dark = grid.flat().filter(Boolean).length / (SIZE * SIZE);
  return sum + 10 * Math.floor(Math.abs(dark - 0.5) * 20);
}

const best = MASKS.map((_, i) => draw(i)).sort((a, b) => penalty(a) - penalty(b))[0];
const path = best.flatMap((row, r) => row.map((on, c) => (on ? `M${c + QUIET} ${r + QUIET}h1v1h-1z` : ''))).join('');
const side = SIZE + 2 * QUIET;
writeFileSync(
  new URL('../public/app-qr.svg', import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${side}v${side}H0z"/><path fill="#131313" d="${path}"/></svg>\n`,
);
console.log(`apps/storefront/public/app-qr.svg now opens ${url}`);
