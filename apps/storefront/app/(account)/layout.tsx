import type { Metadata } from 'next';
import site from '@/content/site.json';

export const metadata: Metadata = site.pages['myaccount'];

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
