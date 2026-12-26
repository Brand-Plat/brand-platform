import type { Metadata } from 'next';
import GetTheLookPage from '@/components/get-the-look/get-the-look-page';
import type { GetTheLookData } from '@/components/get-the-look/types';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import site from '@/content/site.json';
import data from '@/seed/get-the-look/women.json';

export const metadata: Metadata = site.pages['get-the-look-women'];

export default async function GetTheLookWomen({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { style, styleFilter } = await searchParams;
  return (
    <GetTheLookPage
      data={data as unknown as GetTheLookData}
      shop="women"
      style={style ?? styleFilter}
      header={<Header shop="women" />}
      footer={<Footer />}
    />
  );
}
