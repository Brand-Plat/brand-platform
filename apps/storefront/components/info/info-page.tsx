import '@/styles/info.css';
import type { HelpView, InfoView } from '@/lib/data/info-types';
import BrandsPage from './brands-page';
import GiftCardPage from './gift-card-page';
import { HelpArticle, HelpHome, HelpList } from './help-pages';
import NewsletterPage from './newsletter-page';
import TextPage from './text-page';

/** Help, the legal texts, a digital gift card, Brands A–Z and the newsletter's own page. */
export default function InfoPage({ view, path }: { view: InfoView | HelpView; path: string }) {
  switch (view.kind) {
    case 'help-home':
      return <HelpHome />;
    case 'help-list':
      return <HelpList view={view} />;
    case 'help-article':
      return <HelpArticle view={view} />;
    case 'text':
      return <TextPage page={view.page} />;
    case 'gift-card':
      return <GiftCardPage design={view.design} />;
    case 'brands':
      return <BrandsPage view={view} path={path} />;
    case 'newsletter':
      return <NewsletterPage />;
  }
}
