import { mediaOrigins } from '@/lib/media/origins';
import { placeholder } from '@/lib/media/serve';

const ORIGINS = mediaOrigins(process.env.SEED_MEDIA_ORIGINS);

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const [kind = '', ...rest] = (await params).path;
  const origin = ORIGINS.get(kind);
  if (origin)
    return new Response(null, {
      status: 307,
      headers: {
        Location: origin + rest.map(encodeURIComponent).join('/') + new URL(request.url).search,
        'Cache-Control': 'public, max-age=86400',
      },
    });
  return kind.includes('video') ? new Response(null, { status: 404 }) : placeholder();
}
