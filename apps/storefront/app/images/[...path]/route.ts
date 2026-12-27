import { placeholder, seedPicture } from '@/lib/media/serve';

// biome-ignore lint/style/useNamingConvention: Next.js finds a route's handler by its HTTP method's name
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return (await seedPicture((await params).path, request.headers.get('range'))) ?? placeholder();
}
