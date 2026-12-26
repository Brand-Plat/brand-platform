import type { ReactNode } from 'react';
import FollowPill from '@/components/ui/follow-pill';
import { atWidth } from '@/lib/utils/picture';
import CreatorStats from './creator-stats';
import type { CreatorProfile } from './types';

/** Who a creator is, under their page's top: their picture over its lower edge, then name, numbers and their own words. */
export function CreatorWho({
  creator,
  name,
  children,
}: {
  creator: Pick<CreatorProfile, 'avatar' | 'bio' | 'postsLabel' | 'counts'>;
  name: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="profile__who">
      <img className="profile__picture" src={creator.avatar} alt="" />
      <div>
        {name}
        <CreatorStats creator={creator} />
        {creator.bio && <p className="profile__bio">{creator.bio.trim()}</p>}
      </div>
      {children}
    </div>
  );
}

export default function CreatorHeader({ creator }: { creator: CreatorProfile }) {
  const { hero } = creator;
  return (
    <header className={`profile${hero ? '' : ' profile--plain'}`}>
      {hero && (
        <div className="profile__cover bitten">
          <picture>
            <source srcSet={atWidth(hero.phone?.image ?? hero.image, 800)} media="(max-width: 767px)" />
            <img
              src={atWidth(hero.image, 1386)}
              srcSet={`${atWidth(hero.image, 1386)} 1x, ${atWidth(hero.image)} 2x`}
              alt={hero.alt}
              fetchPriority="high"
            />
          </picture>
          <div className="bite">
            <FollowPill name={creator.name} testId="follow-creator-button" />
          </div>
        </div>
      )}
      <CreatorWho creator={creator} name={<h1 className="profile__name">{creator.name}</h1>}>
        {!hero && <FollowPill name={creator.name} testId="follow-creator-button" />}
      </CreatorWho>
    </header>
  );
}
