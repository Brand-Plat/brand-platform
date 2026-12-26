import type { Metadata } from 'next';
import HomePage from '@/components/home/home-page';
import site from '@/content/site.json';

export const metadata: Metadata = site.pages['men-home'];

export default function Home() {
  return <HomePage shop="men" />;
}
