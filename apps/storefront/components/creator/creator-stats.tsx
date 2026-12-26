import { shortCount } from '@/lib/utils/count';
import type { CreatorProfile } from './types';

/** Under a creator's name: how much they've posted, how many follow them and how often their looks were saved. What isn't known is left out. */
export default function CreatorStats({ creator }: { creator: Pick<CreatorProfile, 'postsLabel' | 'counts'> }) {
  const posts = Number.parseInt(creator.postsLabel ?? '', 10) || 0;
  const { followers = null, favourites = 0 } = creator.counts ?? {};
  const stats = [
    { count: posts, one: 'post', many: 'posts', shown: posts > 0 },
    { count: followers ?? 0, one: 'follower', many: 'followers', shown: followers !== null },
    { count: favourites, one: 'favourite', many: 'favourites', shown: favourites > 0 },
  ].filter((stat) => stat.shown);
  return (
    <ul className="creator-stats" role="list">
      {stats.map(({ count, one, many }) => (
        <li key={many}>
          <strong>{shortCount(count)}</strong> {count === 1 ? one : many}
        </li>
      ))}
    </ul>
  );
}
