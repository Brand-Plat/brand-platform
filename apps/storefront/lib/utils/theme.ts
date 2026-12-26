import designer from '@/seed/designer-pages.json';

const PATHS = new Set<string>(designer.paths);

/** The theme class for a page's address ("" for the usual look). */
export function themeOf(pathname: string): string {
  const p = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return /^\/(premium-|designer-)/.test(p) || PATHS.has(p) ? 'theme-designer' : '';
}
