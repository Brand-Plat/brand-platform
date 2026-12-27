import CommunicationSlot from '@/components/home/communication-slot';
import SignedIn from '@/components/session/signed-in';
import CategoryCarousel from './category-carousel';
import CollectionCarousel from './collection-carousel';
import Communication from './communication';
import CreatorRow from './creator-row';
import CreatorSpotlight from './creator-spotlight';
import { fitsCutout } from './cutout-banner';
import GetTheLookCarousel from './get-the-look-carousel';
import KidsInterests from './kids-interests';
import OutfitInspiration from './outfit-inspiration';
import ProductCarousel from './product-carousel';
import Showstopper, { type ShowstopperLook } from './showstopper';
import StatementEntryPoint from './statement-entry-point';
import StoryCarousel from './story-carousel';
import type { FeedTile } from './types';

const MAX_CUTOUTS = 2;

function bannerLooks(tiles: FeedTile[]) {
  const banners = new Map<FeedTile, ShowstopperLook>();
  let cutouts = 0;
  let sinceCutout = Infinity;
  let turn = 0;
  for (const tile of tiles) {
    if (tile.type !== 'showstopper') continue;
    if (tile.look) {
      banners.set(tile, { kind: tile.look });
      sinceCutout++;
      turn = 0;
      continue;
    }
    if (cutouts < MAX_CUTOUTS && sinceCutout > 2 && !tile.video && fitsCutout(tile.title, tile.subtitle)) {
      banners.set(tile, { kind: 'cutout' });
      cutouts++;
      sinceCutout = 0;
      continue;
    }
    sinceCutout++;
    if (tile.video || tile.products.length < 3 || turn++ % 2 === 0) {
      banners.set(tile, { kind: 'banner' });
    } else {
      banners.set(tile, { kind: 'lookbook' });
    }
  }
  return banners;
}

export default function HomeTiles({ tiles }: { tiles: FeedTile[] }) {
  const looks = bannerLooks(tiles);
  return tiles.map((tile) => {
    switch (tile.type) {
      case 'product-carousel':
        return tile.signedIn ? (
          <SignedIn key={tile.entityId}>
            <ProductCarousel tile={tile} />
          </SignedIn>
        ) : (
          <ProductCarousel key={tile.entityId} tile={tile} />
        );
      case 'get-the-look':
        return <GetTheLookCarousel key={tile.entityId} tile={tile} />;
      case 'story-carousel':
        return <StoryCarousel key={tile.entityId} tile={tile} />;
      case 'category-carousel':
        return <CategoryCarousel key={tile.entityId} tile={tile} />;
      case 'kids-interests':
        return <KidsInterests key="kids-interests" />;
      case 'showstopper':
        return <Showstopper key={tile.entityId} tile={tile} look={looks.get(tile)} />;
      case 'statement-entry-point':
        return <StatementEntryPoint key={tile.entityId} tile={tile} />;
      case 'communication':
        return <Communication key={tile.entityId} tile={tile} />;
      case 'communication-slot':
        return (
          <CommunicationSlot key={tile.slot} slot={tile.slot}>
            {tile.tiles.map((message) => (
              <Communication key={message.entityId} tile={message} />
            ))}
          </CommunicationSlot>
        );
      case 'collection-card-carousel':
      case 'popular-collection-carousel':
        return <CollectionCarousel key={tile.entityId} tile={tile} />;
      case 'outfit-inspiration':
        return <OutfitInspiration key={tile.entityId} tile={tile} />;
      case 'creator-row':
        return <CreatorRow key={tile.entityId} tile={tile} />;
      case 'creator-spotlight':
        return <CreatorSpotlight key={tile.entityId} tile={tile} />;
      default:
        return null;
    }
  });
}
