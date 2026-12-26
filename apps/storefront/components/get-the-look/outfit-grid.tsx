import OutfitCard from './outfit-card';
import type { GetTheLookData } from './types';

export default function OutfitGrid({ data, outfitIds }: { data: GetTheLookData; outfitIds: string[] }) {
  return (
    <ul className="looks__grid" role="list">
      {outfitIds.map((id) => (
        <li key={id}>
          <OutfitCard outfit={data.outfits[id]!} creator={data.creators[data.outfits[id]!.creator]!} withCreator />
        </li>
      ))}
    </ul>
  );
}
