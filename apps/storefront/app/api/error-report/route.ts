const DIGEST = /^[A-Za-z0-9_-]{1,64}$/;
const PATH = /^\/[A-Za-z0-9._~/-]{0,300}$/;
const MAX_BYTES = 1024;
const MAX_A_MINUTE = 30;
const MINUTE = 60_000;

let since = 0;
let written = 0;

function mayWrite() {
  const now = Date.now();
  if (now - since >= MINUTE) {
    since = now;
    written = 0;
  }
  written += 1;
  return written <= MAX_A_MINUTE;
}

async function shortBody(request: Request): Promise<string | null> {
  if (!request.body) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function parse(text: string): { digest?: unknown; path?: unknown } {
  try {
    return (JSON.parse(text) ?? {}) as { digest?: unknown; path?: unknown };
  } catch {
    return {};
  }
}

const refuse = (status: number) => new Response(null, { status });

// biome-ignore lint/style/useNamingConvention: Next.js finds a route's handler by its HTTP method's name
export async function POST(request: Request) {
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return refuse(415);
  const text = await shortBody(request);
  if (text === null) return refuse(413);
  const { digest, path } = parse(text);
  if (typeof path !== 'string' || !PATH.test(path)) return refuse(400);
  if (digest !== undefined && (typeof digest !== 'string' || !DIGEST.test(digest))) return refuse(400);
  if (!mayWrite()) return refuse(429);
  console.info(`error report: ${digest ?? 'no digest'} on ${path.replace(/\d{7,}/g, '***')}`);
  return new Response(null, { status: 204 });
}
