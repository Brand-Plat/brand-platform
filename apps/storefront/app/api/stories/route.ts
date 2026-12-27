import type { NextRequest } from 'next/server';
import { getStory } from '@/lib/data/stories';

// biome-ignore lint/style/useNamingConvention: Next.js finds a route's handler by its HTTP method's name
export async function GET(request: NextRequest) {
  const story = await getStory(request.nextUrl.searchParams.get('id') ?? '');
  if (!story) return Response.json({ error: 'not found' }, { status: 404 });
  return Response.json(story);
}
