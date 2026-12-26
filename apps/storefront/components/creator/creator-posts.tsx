import CreatorVideo from '@/components/creator/creator-video';
import OutfitCard from '@/components/get-the-look/outfit-card';
import { siteHref } from '@/lib/data/links';
import type { CreatorPost } from './types';

export default function CreatorPosts({
  posts,
  creatorName,
  phone,
}: {
  posts: CreatorPost[];
  creatorName: string;
  phone: boolean;
}) {
  return (
    <ul className="posts" role="list">
      {posts.map((post) => (
        <li key={post.id}>
          {post.type === 'outfit' ? (
            <OutfitCard outfit={post} creator={{ name: creatorName, href: '' }} withCreator={false} withWishlist />
          ) : (
            <CreatorVideo
              id={post.id}
              stream={post.stream}
              label={post.label}
              href={phone && !post.shop ? null : siteHref(post.href)}
              shop={!!post.shop}
            />
          )}
        </li>
      ))}
    </ul>
  );
}
