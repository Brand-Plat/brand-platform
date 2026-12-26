import type { Metadata } from 'next';
import GetTheLookPage from '@/components/get-the-look/get-the-look-page';
import type { GetTheLookData } from '@/components/get-the-look/types';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import site from '@/content/site.json';
import data from '@/seed/get-the-look/men.json';

export const metadata: Metadata = site.pages['get-the-look-men'];

export default async function GetTheLookMen({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { style, styleFilter } = await searchParams;
  return (
    <GetTheLookPage
      data={data as unknown as GetTheLookData}
      shop="men"
      style={style ?? styleFilter}
      header={<Header shop="men" />}
      footer={<Footer />}
    />
  );
}
