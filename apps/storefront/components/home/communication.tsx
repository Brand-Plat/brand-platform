import BiteLink from './bite-link';
import TileFrame from './tile-frame';
import type { CommunicationTile } from './types';

export default function Communication({ tile }: { tile: CommunicationTile }) {
  const href = tile.cta?.href ?? tile.href;
  return (
    <TileFrame>
      <section className="message-panel" aria-label={tile.title}>
        {tile.image && (
          <div className="message-panel__phone">
            <img draggable="false" loading="lazy" width={862} height={1764} alt={tile.image.alt} src={tile.image.src} />
          </div>
        )}
        {/* biome-ignore lint/a11y/useAnchorContent: a repeat for the mouse; the BiteLink below leads to the same address by keyboard and screen reader. */}
        {href && <a href={href} tabIndex={-1} aria-hidden="true" className="banner__cover" />}
        <div className="message-panel__text">
          <h2 className="section-title">{tile.title}</h2>
          {tile.subtitle && <p className="message-panel__stars">{tile.subtitle}</p>}
          {tile.description && <p className="message-panel__description">{tile.description}</p>}
        </div>
        {href && <BiteLink href={href} cta={tile.cta?.text.trim() ?? null} title={tile.title} left />}
      </section>
    </TileFrame>
  );
}
