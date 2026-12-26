import CreatorStats from '@/components/creator/creator-stats';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PillText from '@/components/ui/pill-text';
import { getClosetPictures, getCreatorIntro } from '@/lib/data/creators';
import CreatorPhoto from './creator-photo';
import DriftingCloset from './drifting-closet';
import TileFrame from './tile-frame';
import type { CreatorSpotlightTile } from './types';

const COLUMNS = 6;
const PER_COLUMN = 4;

export default async function CreatorSpotlight({ tile }: { tile: CreatorSpotlightTile }) {
  const face = tile.creators[0];
  const creator = face && (await getCreatorIntro(face.id));
  if (!creator) return null;
  const pictures = await getClosetPictures(face.id, COLUMNS * PER_COLUMN);
  const columns = Array.from({ length: COLUMNS }, (_, c) =>
    Array.from({ length: PER_COLUMN }, (_, i) => pictures[(i * COLUMNS + c) % pictures.length]).filter(
      (p) => p !== undefined,
    ),
  );
  return (
    <TileFrame>
      <section className="spotlight" aria-label={`${tile.title}, ${creator.name}`}>
        <DriftingCloset columns={columns} />
        <div className="spotlight__words">
          <h2 className="section-title">{tile.title}</h2>
          <p className="spotlight__line">{tile.subtitle}</p>
          <div className="spotlight__photo bitten">
            <CreatorPhoto src={creator.photo} face={face} />
            <div className="bite">
              <a href={creator.href} className="pill" aria-label={`View profile, ${creator.name}`}>
                <PillText>View profile</PillText>
                <span className="pill__arrow">
                  <ArrowRightIcon />
                </span>
              </a>
            </div>
          </div>
          <p className="spotlight__name">{creator.name}</p>
          <CreatorStats creator={creator} />
          {creator.bio && <p className="spotlight__bio">{creator.bio}</p>}
        </div>
      </section>
    </TileFrame>
  );
}
