import BrandBanner from './brand-banner';
import TileFrame from './tile-frame';
import type { StatementEntryPointTile } from './types';

export default function StatementEntryPoint({ tile }: { tile: StatementEntryPointTile }) {
  return (
    <TileFrame>
      <BrandBanner
        focus={tile.focus}
        phoneFocus={tile.phoneFocus}
        text={tile.text}
        words={tile.words}
        href={tile.href}
        title={tile.title.trim()}
        subtitle={tile.subtitle}
        cta={tile.cta}
        image={{ alt: tile.landscape.alt || tile.portrait.alt, wide: tile.landscape.src, narrow: tile.portrait.src }}
        scrollId={`${tile.entityId}__${tile.shortId}`}
      />
    </TileFrame>
  );
}
