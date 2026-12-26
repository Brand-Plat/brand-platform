import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import BoardPage from '@/components/board/board-page';
import FavouritesBoardSync from '@/components/board/favourites-board-sync';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import { NOT_FOUND_TITLE } from '@/components/layout/shop-not-found';
import ShopShell from '@/components/layout/shop-shell';
import RecommendationsInfo from '@/components/ui/recommendations-info';
import { getDevice } from '@/lib/auth/device';
import { withSiteHrefs } from '@/lib/data/links';
import { getProduct } from '@/lib/data/products';
import type { Board } from '@/lib/data/types';
import { themeOf } from '@/lib/utils/theme';

export type BoardQuery = Record<string, string | string[] | undefined>;

export function boardMetadata(board: Board | null): Metadata {
  return { title: board ? `${board.title} | Brand` : NOT_FOUND_TITLE };
}

export async function BoardRoute({ board, path, query }: { board: Board | null; path: string; query: BoardQuery }) {
  if (!board) notFound();
  const { phone } = await getDevice();
  const key = query.item;
  const selected = board.items.find((i) => i.key === key) ?? board.items[0] ?? null;
  const gallery = selected ? ((await getProduct(selected.slug))?.gallery ?? []) : [];
  return (
    <ShopShell header={<Header shop="women" />} footer={<Footer />} appBanner={phone} theme={themeOf(path)}>
      <BoardPage
        board={withSiteHrefs(board)}
        selected={selected}
        gallery={gallery}
        phone={phone}
        list={!phone && query.viewMode === 'list'}
      />
      {board.id === 'favorites' && <FavouritesBoardSync />}
      <RecommendationsInfo />
    </ShopShell>
  );
}
