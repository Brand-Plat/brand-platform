import BrandLogo from '@/components/icons/brand-logo';

/** The logo in its notch: a white dip in the top edge of the blue bar or photo it lies on, in the middle (.club-hero__notch, hero.css). */
export default function LogoNotch({ href = '/', titleId }: { href?: string; titleId: string }) {
  return (
    <div className="club-hero__notch">
      <svg viewBox="0 0 360 74" preserveAspectRatio="none" className="club-hero__notch-svg" aria-hidden="true">
        <path d="M0,0 C48,0 56,66 106,66 L254,66 C304,66 312,0 360,0 Z" fill="currentColor" />
      </svg>
      <a href={href} className="club-hero__logo" aria-label="Brand home">
        <BrandLogo titleId={titleId} />
      </a>
    </div>
  );
}
