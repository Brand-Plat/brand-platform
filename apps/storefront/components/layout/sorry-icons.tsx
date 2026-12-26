import { Icon } from '@/components/icons/icon';

/** The line of icons over a page that says sorry: a page that isn't there, or that couldn't be shown. */
export default function SorryIcons() {
  return (
    <p className="sorry__icons" aria-hidden="true">
      <Icon name="sparkle" />
      <Icon name="search" />
      <Icon name="hanger" />
      <Icon name="sad" />
    </p>
  );
}
