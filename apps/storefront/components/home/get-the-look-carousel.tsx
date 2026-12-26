import OutfitCard from '@/components/get-the-look/outfit-card';
import type { GetTheLookData } from '@/components/get-the-look/types';
import CarouselHeading from '@/components/ui/carousel-heading';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import men from '@/seed/get-the-look/men.json';
import women from '@/seed/get-the-look/women.json';
import TileFrame from './tile-frame';
import type { GetTheLookTile } from './types';

const data = { women, men } as unknown as Record<GetTheLookTile['shop'], GetTheLookData>;

/** The outfits the Steal the look page opens with, each with its creator. */
export default function GetTheLookCarousel({ tile }: { tile: GetTheLookTile }) {
  const { byStyle, outfits, creators } = data[tile.shop];
  return (
    <TileFrame frame={tile.frame}>
      <CarouselHeading title={tile.title} subtitle={tile.subtitle} cta={tile.cta} />
      <ScrollCarousel
        label="the carousel of outfits"
        items={byStyle.style_all!.grid.map((id) => {
          const outfit = outfits[id]!;
          return { key: id, node: <OutfitCard outfit={outfit} creator={creators[outfit.creator]!} withCreator /> };
        })}
      />
    </TileFrame>
  );
}
