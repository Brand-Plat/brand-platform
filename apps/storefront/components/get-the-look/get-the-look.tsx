import '@/styles/creator-page.css';
import StyleFilter from '@/components/get-the-look/style-filter';
import InfoIcon from '@/components/icons/info-icon';
import OutfitGrid from './outfit-grid';
import Spotlight from './spotlight';
import type { GetTheLookData } from './types';

const PHONE_GRID = 24;

const OPENING = 4;

function picturesOf(data: GetTheLookData): Map<string, string> {
  const seen = new Set<string>();
  return new Map(
    data.styles.map(({ value }) => {
      const { grid = [], more = [] } = data.byStyle[value] ?? {};
      const outfits = [...grid.slice(OPENING), ...more, ...grid].flatMap((id) => data.outfits[id] ?? []);
      const outfit = outfits.find((o) => !seen.has(o.creator)) ?? outfits.find((o) => !seen.has(o.image)) ?? outfits[0];
      if (outfit) seen.add(outfit.creator).add(outfit.image);
      return [value, outfit?.image ?? ''];
    }),
  );
}

export default function GetTheLook({ data, style, phone }: { data: GetTheLookData; style: string; phone: boolean }) {
  const selected = data.byStyle[style] ? style : data.styles[0]!.value;
  const feed = data.byStyle[selected];
  const pictures = picturesOf(data);
  return (
    <main id="main-content" tabIndex={-1} className="looks">
      <header className="looks__head">
        <div>
          <h1 className="page-hero__title">Steal the look</h1>
          <p>Shop creators’ outfits, piece by piece</p>
        </div>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label="How recommendations work"
          className="section-heading__info"
        >
          <InfoIcon />
        </button>
      </header>
      <StyleFilter
        styles={data.styles.map((s) => ({ ...s, picture: pictures.get(s.value) ?? '' }))}
        selected={selected}
      />
      <div key={selected}>
        <OutfitGrid data={data} outfitIds={phone ? feed!.grid.slice(0, PHONE_GRID) : feed!.grid} />
        {feed!.spotlight && (
          <Spotlight data={data} creatorId={feed!.spotlight.creator} outfitIds={feed!.spotlight.outfits} />
        )}
        {!phone && feed!.more.length > 0 && <OutfitGrid data={data} outfitIds={feed!.more} />}
      </div>
    </main>
  );
}
