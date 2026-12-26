import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/icons/icon';

/** A note in a box of its own, with an icon before it and, for some, something to do after it. */
export function Notice({ icon, action, children }: { icon?: IconName; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="product-note">
      {icon && <Icon name={icon} />}
      <p>{children}</p>
      {action}
    </div>
  );
}

/** What to know before choosing a size: how the sizes turn out, else a recommendation, else the size guide. */
export function SizeNote({
  advice,
  recommendation,
  guide,
}: {
  advice?: { message: string; icon: boolean } | null | undefined;
  recommendation?: boolean | undefined;
  guide: { label: string; cta: string } | null;
}) {
  const link = (dialog: string, label: string) => (
    <button className="product-link" type="button" aria-haspopup="dialog" data-dialog={dialog}>
      {label}
    </button>
  );
  if (advice) return <Notice {...(advice.icon && { icon: 'ruler' })}>{advice.message}</Notice>;
  if (recommendation)
    return (
      <Notice icon="ruler" action={link('size-recommendation', 'Let us suggest one')}>
        Between two sizes?
      </Notice>
    );
  if (guide)
    return (
      <Notice icon="ruler" action={link('size-guide', guide.cta)}>
        {guide.label}
      </Notice>
    );
  return null;
}
