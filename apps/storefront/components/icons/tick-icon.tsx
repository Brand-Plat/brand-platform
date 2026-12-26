import { IconShape } from './icon';

/** A button's tick: under the pointer it flies off to the upper right and the next one flies in, like the arrows (.fly, design-system.css). */
export default function TickIcon() {
  return (
    <svg viewBox="2 2 20 20" width="1em" height="1em" className="icon fly" focusable="false" aria-hidden="true">
      <g className="arrow__flight">
        <IconShape name="tick" />
        <IconShape name="tick" className="arrow__next" />
      </g>
    </svg>
  );
}
