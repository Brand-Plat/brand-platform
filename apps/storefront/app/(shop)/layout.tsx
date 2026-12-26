import type { Metadata } from 'next';
import site from '@/content/site.json';

export const metadata: Metadata = site.pages['women-home'];

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
