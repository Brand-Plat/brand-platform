import { siteHref } from '@/lib/data/links';

const HREF = /href="([^"]*)"/g;
const decode = (s: string) => s.replace(/&amp;/g, '&');
const encode = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** `hrefOf`: where a link goes; siteHref (a local page when there is one) unless given. */
export function localizeMarkup(html: string, hrefOf: (href: string) => string = siteHref): string {
  return html.replace(HREF, (all, href: string) => {
    if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) return all;
    return `href="${encode(hrefOf(decode(href)))}"`;
  });
}
