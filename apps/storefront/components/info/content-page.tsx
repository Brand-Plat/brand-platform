import TitleCard from '@/components/ui/title-card';
import type { ContentBlock, ContentPage as Page } from '@/lib/data/info-types';
import { keyed } from '@/lib/utils/keyed';
import Blocks, { isWide } from './blocks';

function runs(blocks: ContentBlock[]): { wide: boolean; blocks: ContentBlock[] }[] {
  const out: { wide: boolean; blocks: ContentBlock[] }[] = [];
  for (const block of blocks) {
    const last = out.at(-1);
    if (last?.wide === isWide(block)) last.blocks.push(block);
    else out.push({ wide: isWide(block), blocks: [block] });
  }
  return out;
}

export default function ContentPage({ page }: { page: Page }) {
  return (
    <main id="main-content" className="info-page content-page" tabIndex={-1}>
      <TitleCard title={page.title} />
      {keyed(runs(page.blocks), (run) => (run.wide ? 'wide' : 'text')).map(({ key, item: run }) =>
        run.wide ? (
          <Blocks key={key} blocks={run.blocks} />
        ) : (
          <article key={key} className="prose">
            <Blocks blocks={run.blocks} />
          </article>
        ),
      )}
    </main>
  );
}
