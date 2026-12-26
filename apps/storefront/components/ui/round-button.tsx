import type { ComponentProps } from 'react';
import { Icon, type IconName } from '@/components/icons/icon';

/** A 40px round button with only an icon in it; `label` says what it does. `solid`: a white circle with a hairline, for over pictures. */
export default function RoundButton({
  icon,
  label,
  solid = false,
  className = '',
  ...rest
}: { icon: IconName; label: string; solid?: boolean } & Omit<ComponentProps<'button'>, 'children' | 'aria-label'>) {
  return (
    <button
      type="button"
      {...rest}
      aria-label={label}
      className={`round-button${solid ? ' round-button--solid' : ''} ${className}`.trim()}
    >
      <Icon name={icon} size="m" />
    </button>
  );
}
