import { Icon } from './icon';

/** A drop-down's chevron: down while closed, up while open. */
export default function ChevronDownIcon({
  className = '',
  up = false,
}: {
  className?: string;
  up?: boolean | undefined;
}) {
  return <Icon name={up ? 'chevronUp' : 'chevronDown'} className={className} />;
}
