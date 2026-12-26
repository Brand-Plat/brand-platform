import { formatMoney } from '@repo/contracts/money';
import type { Metadata } from 'next';
import type { Product } from '@/components/home/types';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import ShopShell from '@/components/layout/shop-shell';
import CarouselHeading from '@/components/ui/carousel-heading';
import ProductCard from '@/components/ui/product-card';
import RecommendationsInfo from '@/components/ui/recommendations-info';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import { getBagRows, TREAT } from '@/lib/data/bag-rows';
import { lastShop } from '@/lib/data/last-shop';
import Bag from './_components/bag';

export const metadata: Metadata = { title: { absolute: 'Your bag' } };

function Row({ title, line, products, href }: { title: string; line: string; products: Product[]; href?: string }) {
  return (
    <section className="bag-row" aria-label={title}>
      <CarouselHeading title={title} subtitle={line} cta={href ? { text: 'See more', href } : null} />
      <ScrollCarousel
        label="the carousel of products"
        items={products.map((product) => ({ key: product.sku, node: <ProductCard product={product} /> }))}
      />
    </section>
  );
}

export default async function BagPage() {
  const shop = await lastShop();
  const { picked, treats, wall } = getBagRows(shop);
  return (
    <ShopShell header={<Header shop={shop} />} footer={<Footer />}>
      <main id="main-content" className="bag-page">
        <Bag wall={wall} home={`/${shop}-home/`} />
        <Row
          title="Picked for you"
          line="New favourites, chosen to suit your style"
          products={picked}
          href={shop === 'men' ? '/mens-clothing/' : '/clothing/'}
        />
        <Row title={`Treats under ${formatMoney(TREAT * 100)}`} line="Want to indulge a bit?" products={treats} />
      </main>
      <RecommendationsInfo />
    </ShopShell>
  );
}
