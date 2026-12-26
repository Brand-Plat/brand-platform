import type { Metadata } from 'next';
import HomePage from '@/components/home/home-page';
import site from '@/content/site.json';

export const metadata: Metadata = site.pages['kids-home'];

export default function Home() {
  return <HomePage shop="kids" />;
}
