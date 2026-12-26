import HeartIcon from '@/components/icons/heart-icon';
import FollowButton, { FollowIcon } from '@/components/ui/follow-button';
import { siteHref } from '@/lib/data/links';
import type { Creator, Outfit } from './types';

/**
 * One outfit: its photo, which opens it, a favourite button in the corner and,
 * with `withCreator`, whose it is and a Follow button. A creator's own page
 * leaves the creator out, and their spotlight the heart too.
 */
export default function OutfitCard({
  outfit,
  creator,
  withCreator,
  withWishlist = withCreator,
}: {
  outfit: Pick<Outfit, 'href' | 'alt' | 'label' | 'image' | 'items'>;
  creator: Creator;
  withCreator: boolean;
  withWishlist?: boolean;
}) {
  return (
    <article className="look-card" data-testid="outfit-card">
      <a
        className="look-card__photo"
        href={siteHref(outfit.href)}
        aria-label={outfit.label ?? `Steal the look, outfit by ${creator.name}, ${outfit.alt}`}
        data-card-type="media"
      >
        <img src={outfit.image} alt={outfit.alt} loading="lazy" width={576} height={831} draggable={false} />
      </a>
      {withWishlist && (
        <div className="look-card__heart bite bite--top">
          <button type="button" aria-label="Save this outfit" data-testid="wishlist-icon">
            <HeartIcon />
          </button>
        </div>
      )}
      {withCreator && (
        <div className="look-card__by">
          <a className="look-card__creator" href={creator.href} aria-label={`Created by ${creator.name}`}>
            {creator.avatar && <img src={creator.avatar} alt="" loading="lazy" draggable={false} />}
            <span>{creator.name}</span>
          </a>
          <FollowButton
            name={creator.name}
            className="look-card__follow"
            aria-label={`Follow ${creator.name}`}
            data-testid="follow-creator-button"
          >
            <FollowIcon />
            <span>Follow</span>
          </FollowButton>
        </div>
      )}
    </article>
  );
}
