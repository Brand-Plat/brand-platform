import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/icons/icon';

/** A header panel with nothing to list yet: its icon in a white circle, two large lines, what goes here, and the way on. */
export default function PopEmpty({
  icon,
  lines,
  text,
  children,
  testId,
}: {
  icon: IconName;
  lines: string[];
  text: string;
  children?: ReactNode;
  testId?: string;
}) {
  return (
    <div className="pop-empty" data-testid={testId}>
      <span className="pop-empty__icon" aria-hidden="true">
        <Icon name={icon} size="m" />
      </span>
      <h2 className="pop-title">
        {lines.map((line) => (
          <span key={line}>{line} </span>
        ))}
      </h2>
      <p>{text}</p>
      {children}
    </div>
  );
}
