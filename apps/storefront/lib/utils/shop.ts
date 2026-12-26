/** The three shops the header switches between. */
export type Shop = 'women' | 'men' | 'kids';

/** How each shop is named in content keys (content/navigation/categories.json) and in the phone menu. */
export const shops: Record<Shop, { key: 'women-home' | 'men-home' | 'kids-home'; label: 'Women' | 'Men' | 'Kids' }> = {
  women: { key: 'women-home', label: 'Women' },
  men: { key: 'men-home', label: 'Men' },
  kids: { key: 'kids-home', label: 'Kids' },
};
