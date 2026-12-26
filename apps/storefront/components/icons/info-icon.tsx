import { Icon } from './icon';

export default function InfoIcon({ className }: { className?: string }) {
  return <Icon name="info" {...(className ? { className } : {})} />;
}
