import TitleCard from '@/components/ui/title-card';
import type { ContentBlock, ContentPage as Page } from '@/lib/data/info-types';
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
      {runs(page.blocks).map((run, i) =>
        run.wide ? (
          <Blocks key={i} blocks={run.blocks} />
        ) : (
          <article key={i} className="prose">
            <Blocks blocks={run.blocks} />
          </article>
        ),
      )}
    </main>
  );
}
