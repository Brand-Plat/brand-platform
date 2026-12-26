import { notFound } from 'next/navigation';
import { lookMetadata, renderLook } from '@/components/look/look-route';
import { getLook } from '@/lib/data/looks';

export const metadata = lookMetadata;

export default async function Outfit({ params }: { params: Promise<{ id: string }> }) {
  const look = await getLook('outfits', (await params).id);
  if (!look) notFound();
  return renderLook(look);
}
