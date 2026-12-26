import { Icon } from './icon';

/** The shopping bag, filled in once it holds something. */
export default function BagIcon({ full = false }: { full?: boolean }) {
  return <Icon name={full ? 'bagFull' : 'bag'} />;
}
