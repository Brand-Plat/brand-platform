import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import HeaderBar from '@/components/layout/header/header-bar';
import PillText from '@/components/ui/pill-text';
import type { Shop } from '@/lib/utils/shop';
import AppCard from './app-card';

type Way = { label: string; href: string };

const HERO_COPY: Record<Shop, { title: string; quiet: string; body: string; ways: [Way, Way] }> = {
  women: {
    title: 'Refresh, restyle,',
    quiet: 'rediscover',
    body: 'Fresh seasonal edits, timeless essentials and bold new drops, curated every week.',
    ways: [
      { label: 'Shop new in', href: '/new-in-women/' },
      { label: 'Steal the look', href: '/get-the-look-women/' },
    ],
  },
  men: {
    title: 'Refresh, restyle,',
    quiet: 'modern menswear',
    body: 'Sharp tailoring, technical outerwear and everyday staples built for how you move.',
    ways: [
      { label: 'Shop new in', href: '/new-in-men/' },
      { label: 'Steal the look', href: '/get-the-look-men/' },
    ],
  },
  kids: {
    title: 'Bright, comfy,',
    quiet: 'built for adventure',
    body: 'Easy layers, durable footwear and playful shapes made to keep up all day.',
    ways: [
      { label: 'Shop new in', href: '/kids/?order=activation_date' },
      { label: 'Gift ideas', href: '/gifts-for-kids/' },
    ],
  },
};

export default function ClubHero({ shop }: { shop: Shop }) {
  const copy = HERO_COPY[shop];

  return (
    <section className="club-hero-shell" aria-label={`${shop} featured hero`}>
      <div className="club-hero">
        <div className="club-hero__photo">
          <img src="/images/home/hero-cobalt.jpg" alt="" className="club-hero__bg" fetchPriority="high" />
          <div className="club-hero__scrim" aria-hidden="true" />
        </div>

        <HeaderBar shop={shop} />

        <div className="club-hero__bottom">
          <div>
            <p className="club-hero__headline">
              {copy.title}
              <span>{copy.quiet}</span>
            </p>
            <p className="club-hero__subcopy">{copy.body}</p>
            <div className="club-hero__ways">
              <a href={copy.ways[0].href} className="pill pill--key">
                <PillText>{copy.ways[0].label}</PillText>
                <span className="pill__arrow">
                  <ArrowRightIcon />
                </span>
              </a>
              <a href={copy.ways[1].href} className="pill pill--glass">
                <PillText>{copy.ways[1].label}</PillText>
              </a>
            </div>
          </div>
          <AppCard />
        </div>
      </div>
    </section>
  );
}
