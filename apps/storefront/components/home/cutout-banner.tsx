import { useId } from 'react';
import InfoIcon from '@/components/icons/info-icon';
import { keyed } from '@/lib/utils/keyed';

const OUTLINE =
  'M0.1,0 L0.56,0 C0.63,0 0.65,0.08 0.72,0.08 L0.9,0.08 Q1,0.08 1,0.16 L1,0.92 Q1,1 0.9,1 L0.44,1 ' +
  'C0.37,1 0.35,0.92 0.28,0.92 L0.1,0.92 Q0,0.92 0,0.84 L0,0.08 Q0,0 0.1,0 Z';

type Word = { text: string; quiet: boolean };

function words(title: string, subtitle: string | null | undefined): Word[] {
  const split = (text: string, quiet: boolean) =>
    text
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => ({ text: word, quiet }));
  return [...split(title, false), ...split(subtitle ?? '', true)];
}

const width = (word: string) =>
  [...word].reduce(
    (sum, c) => sum + (/[ijltfrI'’.,:!-]/.test(c) ? 0.31 : /[mwMW&]/.test(c) ? 0.84 : /[A-Z0-9]/.test(c) ? 0.68 : 0.54),
    0,
  );

export function fitsCutout(title: string, subtitle: string | null | undefined): boolean {
  const all = words(title, subtitle);
  return (all.length === 3 || all.length === 4) && all.every((word) => word.text.length <= 9);
}

export default function CutoutBanner({
  id,
  href,
  title,
  subtitle,
  image,
  alt,
  cta,
}: {
  id?: string | undefined;
  href: string;
  title: string;
  subtitle: string;
  image?: string | undefined;
  alt: string;
  cta: string | null;
}) {
  const clip = `cutout-${useId().replace(/[^\w-]/g, '')}`;
  const all = words(title, subtitle);
  const lines: (Word | null)[][] =
    all.length === 3
      ? [
          [all[0]!, all[1]!],
          [null, all[2]!],
        ]
      : [all.slice(0, 2), all.slice(2, 4)];
  return (
    <section id={id} className="cutout" aria-label={`${title}, ${subtitle}`}>
      <svg width="0" height="0" aria-hidden="true" className="cutout__outline">
        <clipPath id={clip} clipPathUnits="objectBoundingBox">
          <path d={OUTLINE} />
        </clipPath>
      </svg>
      <h2
        className="cutout__words"
        style={
          {
            '--longest': Math.max(...all.map((word) => width(word.text))).toFixed(2),
            '--line': Math.max(...lines.map((line) => line.reduce((n, word) => n + (word?.text.length ?? 0) + 1, 0))),
          } as React.CSSProperties
        }
        aria-label={`${title} ${subtitle}`}
      >
        {keyed(lines, (line) => line.map((word) => word?.text).join(' ')).map(({ key, item: line }) => (
          <span key={key} className="cutout__line" aria-hidden="true">
            {keyed(line, (word) => word?.text ?? '').map(({ key: place, item: word }) => (
              <span key={place} className={word?.quiet ? 'is-quiet' : undefined}>
                {word?.text}
              </span>
            ))}
          </span>
        ))}
      </h2>
      <a
        href={href}
        className="cutout__card"
        style={{ clipPath: `url(#${clip})` }}
        aria-label={`${cta ?? 'Open'}, ${title}`}
      >
        {image && <img src={image} alt={alt} loading="lazy" />}
      </a>
      <button
        type="button"
        className="cutout__info"
        aria-label="How recommendations work"
        aria-haspopup="dialog"
        aria-expanded="false"
      >
        <InfoIcon />
      </button>
    </section>
  );
}
