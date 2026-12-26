import { atWidth } from '@/lib/utils/picture';
import type { LandingBlock } from './types';

const MANY = 4;

function ofBlock(block: LandingBlock): (string | null | undefined)[] {
  switch (block.type) {
    case 'collection-card-carousel':
    case 'collection-gallery':
      return block.logos ? [] : block.cards.map((card) => card.image.src);
    case 'story-mosaic':
    case 'story-carousel':
      return block.stories.map((story) => story.image?.src);
    case 'highlight':
      return [block.logos ? null : block.image?.src];
    case 'showstopper':
      return [block.image?.narrow];
    default:
      return [];
  }
}

/** Some of a page's own pictures, for beside its title: from as many of its blocks as there are, the lower ones first, so they aren't seen twice at once. */
export function picturesOf(blocks: LandingBlock[]): string[] {
  const sets = blocks.map((block) => ofBlock(block).filter((src): src is string => !!src)).filter((set) => set.length);
  const found = new Set<string>();
  const longest = Math.max(0, ...sets.map((set) => set.length));
  for (let nth = 0; nth < longest && found.size < MANY; nth++)
    for (const set of [...sets].reverse()) {
      const src = set[nth];
      if (src && found.size < MANY) found.add(atWidth(src, 400));
    }
  return [...found];
}
