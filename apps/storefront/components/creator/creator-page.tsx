import '@/styles/creator-page.css';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PillText from '@/components/ui/pill-text';
import CreatorCloset from './creator-closet';
import CreatorHeader from './creator-header';
import CreatorPosts from './creator-posts';
import SuggestedCreators from './suggested-creators';
import type { CreatorProfile } from './types';

export default function CreatorPage({ creator, phone }: { creator: CreatorProfile; phone: boolean }) {
  return (
    <main id="main-content" tabIndex={-1} className="creator">
      <CreatorHeader creator={creator} />
      <div className="section-heading creator__latest">
        <div className="section-heading__words">
          <h2 className="section-title">Fresh from {creator.name}</h2>
          <p className="section-heading__line">The newest outfits, every piece in the shop</p>
        </div>
      </div>
      {creator.feed.map((part) => {
        switch (part.kind) {
          case 'posts':
            return (
              <CreatorPosts
                key={`posts-${part.from}`}
                posts={creator.posts.slice(part.from, part.to)}
                creatorName={creator.name}
                phone={phone}
              />
            );
          case 'closet':
            return creator.closet && <CreatorCloset key="closet" closet={creator.closet} />;
          case 'suggested':
            return creator.suggested.length > 0 && <SuggestedCreators key="suggested" creators={creator.suggested} />;
          case 'divider':
            return creator.divider && <Seen key="divider" divider={creator.divider} />;
          default:
            return null;
        }
      })}
      <MoreCreators href={creator.getTheLookHref} />
    </main>
  );
}

function Seen({ divider }: { divider: NonNullable<CreatorProfile['divider']> }) {
  return (
    <div className="creator-seen">
      <span>{divider.text}</span>
      <div
        role="progressbar"
        aria-label={divider.text}
        aria-valuenow={Number(divider.value)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span style={{ transform: divider.transform }} />
      </div>
    </div>
  );
}

function MoreCreators({ href }: { href: string }) {
  return (
    <section className="sky-panel bitten call-panel">
      <div className="sky-panel__words">
        <h2 className="display">
          <span>One closet down,</span> <span>plenty to go</span>
        </h2>
        <p>Meet the rest of our creators and borrow an outfit or two.</p>
      </div>
      <div className="bite bite--left">
        <a className="pill pill--key" href={href}>
          <PillText>Steal the look</PillText>
          <span className="pill__arrow">
            <ArrowRightIcon />
          </span>
        </a>
      </div>
    </section>
  );
}
