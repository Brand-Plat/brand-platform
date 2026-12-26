import TopStrip from '@/components/layout/top-strip';
import type { Shop } from '@/lib/utils/shop';
import HeaderBar from './header-bar';

/** The header of every page but the homes: the strip, then the home hero's header on a slim bar of the same sky. */
export default function Header({ shop, onCategory }: { shop: Shop | 'general'; onCategory?: boolean }) {
  return (
    <>
      <TopStrip />
      <div className="club-hero-shell club-hero-shell--bar">
        <div className="club-hero club-hero--bar">
          <HeaderBar shop={shop} onCategory={onCategory} />
        </div>
      </div>
    </>
  );
}
