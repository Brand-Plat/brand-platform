import { Icon } from './icon';

export default function ChevronRightIcon({ className }: { className?: string }) {
  return <Icon name="chevronRight" {...(className ? { className } : {})} />;
}
