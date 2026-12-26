import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ContentPage from '@/components/info/content-page';
import TextPage from '@/components/info/text-page';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import ShopShell from '@/components/layout/shop-shell';
import { getContentPage } from '@/lib/data/content-pages';
import { lastShop } from '@/lib/data/last-shop';
import '@/styles/info.css';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ previewToken?: string | string[] }> };

async function load({ params, searchParams }: Props) {
  const { previewToken } = await searchParams;
  const token = typeof previewToken === 'string' ? previewToken : undefined;
  const page = await getContentPage((await params).slug, token);
  if (!page) notFound();
  return { page, preview: Boolean(token) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { page, preview } = await load(props);
  return { title: `${page.title} | Brand`, ...(preview && { robots: { index: false } }) };
}

export default async function TeamPage(props: Props) {
  const { page, preview } = await load(props);
  return (
    <ShopShell header={<Header shop={await lastShop()} />} footer={<Footer />} appBanner={false}>
      {preview && <p className="preview-note">Preview: customers can’t see this version yet.</p>}
      {page.kind === 'POLICY' ? <TextPage page={page} /> : <ContentPage page={page} />}
    </ShopShell>
  );
}
