import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ClosetPage from '@/components/closet/closet-page';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import ShopShell from '@/components/layout/shop-shell';
import { closetFilters, closetPage, getCloset } from '@/lib/data/closets';
import { getCreator } from '@/lib/data/creators';
import { closetQuery, readClosetQuery } from '@/lib/utils/closet-filters';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

const COLUMNS = 4;
const PER_COLUMN = 4;

async function load({ params, searchParams }: Props) {
  const { id } = await params;
  const query = await searchParams;
  const [closet, creator] = await Promise.all([getCloset(id), getCreator(id)]);
  if (!closet || !creator || query.collection !== closet.collection) notFound();
  const page = await closetPage(closet, query);
  if (!page) notFound();
  const { filters, pool } = await closetFilters(closet);
  const selection = readClosetQuery(query, filters);
  const items = pool.map(({ values, price, toggles, added }) => ({ values, price, toggles, added }));
  const clothes = pool.filter(({ values }) => values.product_groups?.includes('clothing'));
  const pictures = [...clothes, ...pool].flatMap(({ product: { image } }) => image?.medium || image?.small || []);
  const hung = [...new Set(pictures)].slice(0, COLUMNS * PER_COLUMN);
  const wall = Array.from({ length: COLUMNS }, (_, c) => hung.filter((_, i) => i % COLUMNS === c)).filter(
    (c) => c.length,
  );
  return { closet, wall, page, filters, items, selection, query: closetQuery(selection), creator };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { closet } = await load(props);
  return { title: closet.title };
}

export default async function CreatorCloset(props: Props) {
  const { closet, creator, wall, page, filters, items, selection, query } = await load(props);
  return (
    <ShopShell header={<Header shop={creator.shop} />} footer={<Footer />}>
      <ClosetPage
        closet={closet}
        profile={creator}
        wall={wall}
        page={page}
        filters={filters}
        items={items}
        selection={selection}
        query={query}
      />
    </ShopShell>
  );
}
