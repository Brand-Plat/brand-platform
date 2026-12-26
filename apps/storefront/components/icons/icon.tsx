import type { CSSProperties } from 'react';
import { SHAPES, type Shape } from './shapes';

export type IconName = keyof typeof SHAPES;

/** An icon's lines, for the few places that draw them inside an <svg> of their own. */
export function IconShape({ name, className }: { name: IconName; className?: string }) {
  const shapes: readonly Shape[] = SHAPES[name];
  return (
    <g className={className}>
      {shapes.map(({ d, solid, hole, width }) =>
        solid ? (
          <path key={d} d={d} fill="currentColor" fillRule={hole ? 'evenodd' : undefined} stroke="none" />
        ) : (
          <path key={d} d={d} strokeWidth={width} />
        ),
      )}
    </g>
  );
}

/**
 * One of the shop's icons (shapes.ts). It is as tall as the text around it
 * unless `size` or a style says otherwise: s 16px, m 24px, l 32px. Decorative
 * by default; `title` gives it a name when nothing else around it does.
 */
export function Icon({
  name,
  size,
  title,
  className = '',
  style,
}: {
  name: IconName;
  size?: 's' | 'm' | 'l';
  title?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const classes = ['icon', size && `icon--${size}`, name === 'plus' && 'plus', className].filter(Boolean).join(' ');
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: the spread below names it with aria-label or hides it as decoration
    <svg
      viewBox="2 2 20 20"
      width="1em"
      height="1em"
      className={classes}
      style={style}
      focusable="false"
      {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
    >
      <IconShape name={name} />
    </svg>
  );
}
