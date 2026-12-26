import { notFound } from 'next/navigation';
import { lookMetadata, renderLook } from '@/components/look/look-route';
import { getLook } from '@/lib/data/looks';

export const metadata = lookMetadata;

export default async function CreatorVideoPage({ params }: { params: Promise<{ id: string; vid: string }> }) {
  const { id, vid } = await params;
  const look = await getLook('videos', vid);
  if (!look || look.creator.id !== id) notFound();
  return renderLook(look);
}
