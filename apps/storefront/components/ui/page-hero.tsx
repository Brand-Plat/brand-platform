import type { ReactNode } from 'react';
import { atWidth } from '@/lib/utils/picture';

export default function PageHero({
  title,
  line,
  text,
  image,
  lowLogo = false,
  action,
  aside,
}: {
  title: string;
  line?: string | null | undefined;
  text?: string | null | undefined;
  image: { alt: string; wide: string; narrow: string } | null;
  lowLogo?: boolean | undefined;
  action?: ReactNode;
  aside?: ReactNode;
}) {
  const words = title && (
    <div className={`page-hero__words${image ? ' bite bite--left' : ''}`}>
      <h1 className="page-hero__title">{title}</h1>
    </div>
  );
  return (
    <header className={`page-hero${image ? '' : ' page-hero--plain'}${title ? '' : ' page-hero--untitled'}`}>
      {!title && <h1 className="brand-sr-only">{image?.alt || 'Collection'}</h1>}
      {image && (
        <div className={`page-hero__photo bitten${lowLogo ? ' has-low-logo' : ''}`}>
          <picture>
            <source srcSet={atWidth(image.narrow, 800)} media="(max-width: 767px)" />
            <img
              src={atWidth(image.wide, 1386)}
              srcSet={`${atWidth(image.wide, 1386)} 1x, ${atWidth(image.wide)} 2x`}
              alt={image.alt}
              fetchPriority="high"
            />
          </picture>
          {action && <div className="bite">{action}</div>}
        </div>
      )}
      {words}
      {!image && action}
      {(line || text || aside) && (
        <div className="page-hero__foot">
          {line && <p className="page-hero__line">{line}</p>}
          {text && <p className={line ? 'page-hero__text' : 'page-hero__line'}>{text}</p>}
          {aside}
        </div>
      )}
    </header>
  );
}
