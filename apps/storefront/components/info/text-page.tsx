import CategoryLink from '@/components/listing/category-link';
import LinkRow from '@/components/listing/link-row';
import TitleCard from '@/components/ui/title-card';
import type { ContentBlock, ContentPage } from '@/lib/data/info-types';
import { longDayOf } from '@/lib/utils/dates';
import { keyed } from '@/lib/utils/keyed';
import Blocks, { anchorOf } from './blocks';
import ContentsList from './contents-list';

const FEW = 3;

const POLICIES = [
  { slug: 'legal-notice', text: 'Legal Notice', href: '/legal-notice/' },
  { slug: 'terms', text: 'Terms & Conditions', href: '/brand-terms/' },
  { slug: 'returns', text: 'Returns Policy', href: '/p/returns/' },
  { slug: 'privacy', text: 'Privacy Notice', href: '/brand-privacy-policy/' },
  { slug: 'accessibility-statement', text: 'Accessibility', href: '/accessibility-statement/' },
];

const isChapter = (b: ContentBlock) => b.blockType === 'heading' && b.data.size !== 'small';

function chaptersOf(blocks: ContentBlock[]) {
  const out: { part: boolean; blocks: ContentBlock[] }[] = [];
  for (const block of blocks) {
    const last = out.at(-1);
    const part = isChapter(block) && block.data.size === 'part';
    if (!last || isChapter(block) || last.part) out.push({ part, blocks: [block] });
    else last.blocks.push(block);
  }
  return out;
}

export default function TextPage({ page }: { page: ContentPage }) {
  const chapters = page.blocks
    .filter(isChapter)
    .map((b) => ({ id: anchorOf(String(b.data.text)), text: String(b.data.text), part: b.data.size === 'part' }));
  const long = chapters.length >= FEW;
  return (
    <main id="main-content" className="info-page policy" tabIndex={-1}>
      <TitleCard
        title={page.title}
        line={page.effectiveFrom && `In force from ${longDayOf(page.effectiveFrom)}, version ${page.versionNo}`}
      />
      <div className="policy__others">
        <LinkRow label="Policies">
          {POLICIES.map(({ slug, text, href }) => (
            <li key={slug}>
              <CategoryLink
                className="category-link"
                href={href}
                aria-current={slug === page.slug ? 'page' : undefined}
              >
                {text}
              </CategoryLink>
            </li>
          ))}
        </LinkRow>
      </div>
      <div className={long ? 'info-columns' : undefined}>
        {long && (
          <>
            <nav className="info-side info-side--contents" aria-label="Contents">
              <p>On this page</p>
              <ContentsList chapters={chapters} />
            </nav>
            <details className="info-contents">
              <summary>On this page</summary>
              <ContentsList chapters={chapters} />
            </details>
          </>
        )}
        <article className="prose">
          {keyed(chaptersOf(page.blocks), ({ part }) => (part ? 'part' : 'chapter')).map(
            ({ key, item: { part, blocks } }) =>
              part ? (
                <Blocks key={key} blocks={blocks} />
              ) : (
                <div key={key} className="policy__chapter">
                  <Blocks blocks={blocks} />
                </div>
              ),
          )}
        </article>
      </div>
    </main>
  );
}
