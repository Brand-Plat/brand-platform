import OutfitCard from '@/components/get-the-look/outfit-card';
import { Notice } from '@/components/product/notice';
import ProductDialogs from '@/components/product/product-dialogs';
import ProductGallery from '@/components/product/product-gallery';
import ProductPanel, { CategoryLink, isSoldOut } from '@/components/product/product-panel';
import CarouselHeading from '@/components/ui/carousel-heading';
import ProductCard from '@/components/ui/product-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import { siteHref } from '@/lib/data/links';
import type { ProductPageData, ProductReviews, SizeChart } from './types';

function Outfits({ heading, cards }: NonNullable<ProductPageData['outfits']>) {
  return (
    <section>
      <CarouselHeading title={heading[0]!} subtitle={heading[1] ?? null} info={false} />
      <ScrollCarousel
        label="a carousel of items"
        className="carousel--three"
        items={cards.map((outfit, i) => ({
          key: `${outfit.href}-${i}`,
          node: (
            <OutfitCard
              outfit={{
                href: siteHref(outfit.href),
                alt: outfit.alt,
                label: outfit.label,
                image: outfit.image ?? '',
                items: outfit.items ?? 0,
              }}
              creator={{
                name: outfit.creator?.name ?? '',
                href: siteHref(outfit.creator?.href ?? '/'),
                avatar: outfit.creator?.avatar ?? undefined,
              }}
              withCreator
            />
          ),
        }))}
      />
    </section>
  );
}

function ProductRow({ heading, seeMore, products }: ProductPageData['carousels'][number]) {
  return (
    <section>
      <CarouselHeading
        title={heading[0]!}
        subtitle={heading[1] ?? null}
        cta={seeMore ? { text: 'See more', href: siteHref(seeMore) } : null}
      />
      <ScrollCarousel
        label="the carousel of products"
        items={products.map((card, i) => ({
          key: `${card.sku}-${i}`,
          node: <ProductCard product={{ ...card, href: siteHref(card.href) }} />,
        }))}
      />
    </section>
  );
}

/** A product: its pictures and the panel to buy it from, then outfits with it and rows of other products. */
export default function ProductPage({
  product,
  chart,
  reviews,
  brands = [],
}: {
  product: ProductPageData;
  chart: SizeChart | null;
  reviews: ProductReviews | null;
  brands?: string[];
}) {
  const { brand, name, colour, gallery } = product;
  const photo = gallery.find((medium) => medium.type === 'image');
  return (
    <main>
      <CategoryLink category={product.category} className="category-bar" />
      {isSoldOut(product) && (
        <div className="stock-note">
          <Notice icon="info">Sold out for now. Pick your size and set a reminder to keep an eye on it.</Notice>
        </div>
      )}
      <div className="product-layout">
        <div className="product-stage">
          <ProductGallery media={gallery} flags={product.flags} usp={product.usp} title={`${brand.name} ${name}`} />
        </div>
        <ProductPanel product={product} />
      </div>
      <div className="product-rows">
        {product.outfits && <Outfits {...product.outfits} />}
        {product.carousels.map((row) => (
          <ProductRow key={row.heading.join(' ')} {...row} />
        ))}
      </div>
      <ProductDialogs
        product={{ brand: brand.name, name, colour, image: photo?.thumb ?? null, imageAlt: photo?.alt ?? '' }}
        chart={chart}
        reviews={reviews}
        recommendation={product.sizeRecommendation ? { brands, sizes: product.sizes } : null}
      />
    </main>
  );
}
