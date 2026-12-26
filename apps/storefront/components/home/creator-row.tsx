import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import { getCreatorIntro } from '@/lib/data/creators';
import { shortCount } from '@/lib/utils/count';
import CreatorPhoto from './creator-photo';
import TileFrame from './tile-frame';
import type { CreatorRowTile } from './types';

export default async function CreatorRow({ tile }: { tile: CreatorRowTile }) {
  const people = await Promise.all(
    tile.creators.map(async (face) => ({ face, creator: await getCreatorIntro(face.id) })),
  );
  return (
    <TileFrame>
      <section className="creators" aria-label={tile.title}>
        <div className="section-heading">
          <div className="section-heading__words">
            <h2 className="section-title">{tile.title}</h2>
            {tile.subtitle && <p className="section-heading__line">{tile.subtitle}</p>}
          </div>
        </div>
        <ScrollCarousel
          label="the creators"
          className="creators__slider"
          listClassName="carousel__list creators__list"
          itemClassName="carousel__item creators__item"
          items={people.flatMap(({ face, creator }) =>
            creator
              ? {
                  key: face.id,
                  node: (
                    <a href={creator.href} className="creators__person">
                      <CreatorPhoto src={creator.photo} face={face} className="creators__photo" />
                      <span className="bite bite--left">
                        <span className="creators__label">
                          <img src={creator.avatar} alt="" loading="lazy" draggable={false} />
                          <span>
                            <span className="creators__name">{creator.name}</span>
                            {creator.counts?.followers != null && (
                              <span className="creators__count">{shortCount(creator.counts.followers)} followers</span>
                            )}
                          </span>
                        </span>
                      </span>
                      <span className="bite">
                        <span className="round">
                          <ArrowRightIcon />
                        </span>
                      </span>
                    </a>
                  ),
                }
              : [],
          )}
        />
      </section>
    </TileFrame>
  );
}
