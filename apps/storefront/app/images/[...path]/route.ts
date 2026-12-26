import { placeholder, seedPicture } from '@/lib/media/serve';

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return (await seedPicture((await params).path, request.headers.get('range'))) ?? placeholder();
}
