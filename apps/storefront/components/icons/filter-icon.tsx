import { Icon } from './icon';

export default function FilterIcon({ className }: { className?: string }) {
  return <Icon name="filter" {...(className ? { className } : {})} />;
}
