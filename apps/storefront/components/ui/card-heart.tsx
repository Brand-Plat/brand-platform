import HeartIcon from '@/components/icons/heart-icon';

/** A card's favourite heart. FavouriteSignIn listens to every one of them. */
export default function CardHeart({ className = 'card-heart' }: { className?: string }) {
  return (
    <button className={className} type="button" aria-label="Add to favourites">
      <HeartIcon />
    </button>
  );
}
