import { expect, test } from '@playwright/test';

const START = ['/', '/women-home', '/men-home', '/kids-home', '/stories/', '/brands/', '/faq/', '/giftvouchers/'];
const DEPTH = process.env.E2E_FULL ? Infinity : 2;
const LIMIT = process.env.E2E_FULL ? 50_000 : 1_500;

const isOutbound = (href: string) => /^(https?:)?\/\/(www\.)?brand\.example/.test(href);
const linksIn = (html: string) => [...html.matchAll(/href="([^"#]+)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&'));

test.describe.configure({ timeout: 3_600_000 });

test('every link opens a page and none goes to www.brand.example', async ({ request, baseURL }, info) => {
  test.skip(info.project.name !== 'desktop', 'same links on every device');
  const base = new URL(baseURL!);
  const seen = new Map<string, number>(START.map((s) => [s, 0]));
  const from = new Map<string, string>();
  const queue = [...START];
  const broken: string[] = [];
  const outbound = new Map<string, string>();
  let visited = 0;

  const norm = (href: string): string | null => {
    try {
      const u = new URL(href, base);
      if (u.origin !== base.origin) return null;
      if (/^\/(_next|images|media|fonts|api)\//.test(u.pathname)) return null;
      return /^\/creator\/[^/]+\/items/.test(u.pathname) ? u.pathname + u.search : u.pathname;
    } catch {
      return null;
    }
  };

  function follow(href: string, p: string) {
    if (isOutbound(href)) {
      if (!outbound.has(href)) outbound.set(href, p);
      return;
    }
    const depth = seen.get(p)!;
    const n = norm(href);
    if (n && !seen.has(n) && depth < DEPTH) {
      seen.set(n, depth + 1);
      from.set(n, p);
      queue.push(n);
    }
  }

  async function visit(p: string) {
    const res = await request.get(p, { maxRedirects: 5, failOnStatusCode: false }).catch((e) => e as Error);
    if (res instanceof Error) return void broken.push(`${p} (${res.message.slice(0, 80)}) from ${from.get(p)}`);
    if (res.status() >= 400) return void broken.push(`${p} → ${res.status()} from ${from.get(p)}`);
    if (!(res.headers()['content-type'] ?? '').includes('text/html')) return;
    for (const href of linksIn(await res.text())) follow(href, p);
  }

  const workers = Array.from({ length: 8 }, async () => {
    while (queue.length && visited < LIMIT) {
      const p = queue.shift()!;
      visited++;
      await visit(p);
    }
  });
  await Promise.all(workers);
  console.log(`links: ${visited} pages visited, ${broken.length} broken, ${outbound.size} to www.brand.example`);
  expect.soft(broken, "local links that don't open").toEqual([]);
  expect
    .soft(
      [...outbound].map(([h, p]) => `${h} (on ${p})`),
      'links to www.brand.example',
    )
    .toEqual([]);
});
