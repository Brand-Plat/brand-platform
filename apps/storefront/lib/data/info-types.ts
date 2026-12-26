import type { Answer } from '@repo/api-client';

type InfoLink = { text: string; href: string };
export type BrandLink = { name: string; href: string };

export type ContentPage = Answer<'getPage'>;
export type ContentBlock = ContentPage['blocks'][number];
export type HelpTopic = { key: string; href: string; name: string };

/** What the team writes in the back office (lib/data/content-pages.ts). */
export type HelpView =
  | { kind: 'help-home' }
  | {
      kind: 'help-list';
      title: string;
      topic: HelpTopic;
      items: { href: string; title: string; text: string | null }[];
    }
  | { kind: 'help-article'; title: string; topic: HelpTopic | null; page: ContentPage }
  | { kind: 'text'; title: string; page: ContentPage };

/** What content/pages/<name>.json has. */
export type InfoView =
  | { kind: 'newsletter' }
  | { kind: 'gift-card'; design: string }
  | {
      kind: 'brands';
      popular: (BrandLink & { products: number })[];
      tabs: InfoLink[];
      sections: { letter: string; brands: BrandLink[] }[];
    };
