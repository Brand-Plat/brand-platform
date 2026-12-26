import type { ReactNode } from 'react';
import InfoIcon from '@/components/icons/info-icon';

/** Why the checkout can't go on, and what to do about it. */
export default function Refused({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <p className="refused" role="alert">
      <InfoIcon className="" />
      <span>{children}</span>
      {action}
    </p>
  );
}
