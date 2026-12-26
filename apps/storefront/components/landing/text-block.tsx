import TileFrame from '@/components/home/tile-frame';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PillText from '@/components/ui/pill-text';
import TitleCard from '@/components/ui/title-card';
import { buttonText } from '@/lib/data/button-text';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'text' }>;

export default function TextBlock({ block, pictures }: { block: Block; pictures?: string[] | undefined }) {
  const link = block.link && (
    <a className="pill" href={block.link.href}>
      <PillText>{buttonText(block.link.text)}</PillText>
      <span className="pill__arrow">
        <ArrowRightIcon />
      </span>
    </a>
  );
  if (pictures)
    return (
      <TileFrame frame={block.frame}>
        <div className="landing-title">
          <TitleCard
            level="h2"
            title={block.title}
            second={block.subtitle}
            text={block.description}
            pictures={pictures}
            action={link}
          />
        </div>
      </TileFrame>
    );
  return (
    <TileFrame frame={block.frame}>
      <section className="statement bitten" data-testid="fabula-text-module">
        <h2 className="display">
          <span data-testid="campaign_text-title">{block.title}</span>
          {block.subtitle && <span data-testid="campaign_text-subtitle">{block.subtitle}</span>}
        </h2>
        {block.description && <p data-testid="campaign_text-description">{block.description}</p>}
        {link && <div className="bite">{link}</div>}
      </section>
    </TileFrame>
  );
}
