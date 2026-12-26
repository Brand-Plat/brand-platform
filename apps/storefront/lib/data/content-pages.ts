import 'server-only';
import type { Answer } from '@repo/api-client';
import { isProblem } from '@repo/api-client';
import { cache } from 'react';
import topics from '@/content/help.json';
import { apiForAll } from '@/lib/auth/api';
import type { ContentPage, HelpTopic, HelpView } from '@/lib/data/info-types';

const POLICIES: Record<string, string> = {
  '/brand-terms/': 'terms',
  '/brand-privacy-policy/': 'privacy',
  '/accessibility-statement/': 'accessibility-statement',
  '/legal-notice/': 'legal-notice',
};
const MOVED: Record<string, string> = {
  'how-do-i-reset-my-password': 'how-do-i-sign-in',
  'which-countries-does-brand-deliver-to': 'where-does-brand-deliver',
  'how-do-i-find-the-qr-code-or-the-return-label-i-generated': 'how-can-i-return-my-order',
};

/** A page by its address; null when nothing is published there. previewToken: a draft the back office is looking at. */
export const getContentPage = cache(async (slug: string, previewToken?: string): Promise<ContentPage | null> => {
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) return null;
  try {
    return await apiForAll('getPage', { params: { slug }, ...(previewToken && { query: { previewToken } }) });
  } catch (error) {
    if (isProblem(error)) return null;
    throw error;
  }
});

/** What a campaign slot shows now; null when it is empty (or can't be asked: a campaign is never worth an error). */
export const getSlot = cache(
  async (slotKey: 'home-hero' | 'home-strip' | 'checkout-note'): Promise<Answer<'getCampaignSlot'>['page']> => {
    try {
      return (await apiForAll('getCampaignSlot', { params: { slotKey } })).page;
    } catch {
      return null;
    }
  },
);

const topicOf = (key: string): HelpTopic | undefined => topics.find((t) => t.key.toLowerCase() === key.toLowerCase());
const helpPages = cache(async () => (await apiForAll('listPages', { query: { pageType: 'HELP' } })).items);

async function helpAt(path: string): Promise<HelpView | null> {
  const [first, second, ...more] = path.replace(/^\/faq\/|\/$/g, '').split('/');
  if (!first) return { kind: 'help-home' };
  if (more.length) return null;
  const name = (second ?? first).match(/^(.+)\.html$/)?.[1]?.toLowerCase();
  const topic = topicOf(first);
  if (!name) {
    if (!topic || second) return null;
    const items = (await helpPages()).filter((p) => p.topic === topic.key);
    return {
      kind: 'help-list',
      title: topic.name,
      topic,
      items: items.map((p) => ({ href: `${topic.href}${p.slug}.html`, title: p.title, text: p.summary })),
    };
  }
  const slug = MOVED[name] ?? name;
  const page = await getContentPage(slug);
  if (!page || page.kind !== 'HELP') return null;
  const own = topic ?? topicOf((await helpPages()).find((p) => p.slug === slug)?.topic ?? '');
  return { kind: 'help-article', title: page.title, topic: own ?? null, page };
}

/** The help page or policy at one of the shop's addresses; null for every other address. */
export async function getWritten(path: string): Promise<HelpView | null> {
  if (path.startsWith('/faq/')) return helpAt(path);
  const slug = POLICIES[path];
  const page = slug ? await getContentPage(slug) : null;
  return page && { kind: 'text', title: page.title, page };
}
