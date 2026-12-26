import { Icon } from './icon';

/** A heart button's two hearts, one over the other: the outline, and the full one while saved or pointed at (.heart-icon, pieces.css). */
export default function HeartIcon() {
  return (
    <span className="heart-icon">
      <Icon name="heart" />
      <Icon name="heartFull" className="heart-icon__full" />
    </span>
  );
}
