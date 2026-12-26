/**
 * The pointer of a small pop-up, like a speech bubble's: it flares out of the
 * pop-up's edge and rounds off at the button it belongs to (.bubble-tail,
 * styles/design-system.css). `x` is the tip's distance from the pop-up's left.
 */
export default function BubbleTail({ x }: { x: number }) {
  return (
    <svg
      className="bubble-tail"
      viewBox="0 0 44 14"
      width="44"
      height="14"
      aria-hidden="true"
      focusable="false"
      style={{ left: x }}
    >
      <path d="M0 14C10 14 13.5 10.5 17.5 4.5C20 .8 24 .8 26.5 4.5C30.5 10.5 34 14 44 14Z" fill="currentColor" />
    </svg>
  );
}

/** Where the tip goes for a pop-up of a given width: at the middle of its button, but off the rounded corners. */
export const tailAt = (middle: number, width: number) => Math.min(Math.max(middle, 38), width - 38);
