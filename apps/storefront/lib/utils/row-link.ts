export type RowLink = { id?: string | null; href?: string; cta?: { href: string } | null };

export function rowHref(banner: RowLink): string | null {
  const collection = banner.id?.match(/^ern:collection:cnc:([\w-]+)$/)?.[1];
  return banner.href ?? banner.cta?.href ?? (collection ? `/collections/${collection}/` : null);
}
