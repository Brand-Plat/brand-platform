import { IconShape } from './icon';

/**
 * A button's or link's arrow, pointing up to the right. While its button is
 * hovered it flies off at that corner and a second one flies in from the
 * opposite corner (.arrow, design-system.css).
 */
export default function ArrowRightIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="2 2 20 20"
      width="1em"
      height="1em"
      className={`icon arrow ${className}`.trim()}
      focusable="false"
      aria-hidden="true"
    >
      <g className="arrow__flight">
        <IconShape name="arrowRight" />
        <IconShape name="arrowRight" className="arrow__next" />
      </g>
    </svg>
  );
}
