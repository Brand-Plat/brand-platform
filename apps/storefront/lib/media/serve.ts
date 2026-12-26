import 'server-only';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { SEED_DIR } from '@/lib/data/seed';

const TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.gif': 'image/gif',
  '.woff2': 'font/woff2',
};
const ROOT = path.join(SEED_DIR, 'media', 'images');

/** A picture from the seed, or null when it isn't there. */
export async function seedPicture(parts: string[], range: string | null): Promise<Response | null> {
  const file = path.join(ROOT, ...parts);
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type || !file.startsWith(ROOT + path.sep)) return null;
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return null;
  const headers: Record<string, string> = {
    'Content-Type': type,
    'Cache-Control': 'public, max-age=86400',
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
  };
  const body = (from: number, to: number) =>
    Readable.toWeb(createReadStream(file, { start: from, end: to })) as ReadableStream;
  const wanted = /^bytes=(\d*)-(\d*)$/.exec(range ?? '');
  if (wanted && (wanted[1] || wanted[2])) {
    const from = wanted[1] ? Number(wanted[1]) : Math.max(0, info.size - Number(wanted[2]));
    const to = wanted[1] && wanted[2] ? Math.min(Number(wanted[2]), info.size - 1) : info.size - 1;
    if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } });
    return new Response(body(from, to), {
      status: 206,
      headers: {
        ...headers,
        'Content-Length': String(to - from + 1),
        'Content-Range': `bytes ${from}-${to}/${info.size}`,
      },
    });
  }
  return new Response(info.size === 0 ? null : body(0, info.size - 1), {
    headers: { ...headers, 'Content-Length': String(info.size) },
  });
}

/** What shows where a picture is missing: a quiet panel in our colours. */
export const placeholder = () =>
  new Response(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice"><rect width="300" height="400" fill="#dfeffb"/><circle cx="150" cy="200" r="46" fill="#95cdf2"/></svg>',
    {
      headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=300' },
    },
  );
