import { Icon } from './icon';

export default function ChevronLeftIcon({ className }: { className?: string }) {
  return <Icon name="chevronLeft" {...(className ? { className } : {})} />;
}
