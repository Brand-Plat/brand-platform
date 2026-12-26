'use client';

import { type ReactNode, type RefObject, useId } from 'react';
import { Icon, type IconName } from '@/components/icons/icon';
import SiteDialog from '@/components/ui/site-dialog';

export type InfoSection = {
  icon: 'basic' | 'profile' | 'search';
  title: string;
  intro: string;
  reasons: { label: string; text: string }[];
};

const ICONS: Record<InfoSection['icon'], IconName> = { basic: 'widget', profile: 'account', search: 'search' };

/** One kind of information: what it is for, and what it is made of. */
export function InfoSectionBlock({ section: { icon, title, intro, reasons } }: { section: InfoSection }) {
  return (
    <section>
      <h3>
        <Icon name={ICONS[icon]} size="m" />
        {title}
      </h3>
      <p>{intro}</p>
      {reasons.length > 0 && (
        <ul>
          {reasons.map(({ label, text }) => (
            <li key={label}>
              <strong>{label}</strong>
              {text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Why something is shown ("How recommendations work", "Sponsored content"),
 * with a way to the preferences. `trigger` gets the focus back.
 */
export default function VisibilityInfoDialog({
  open,
  onClose,
  trigger,
  title,
  intro,
  preferences,
  closeLabel,
  children,
}: {
  open: boolean;
  onClose: () => void;
  trigger: RefObject<HTMLElement | null>;
  title: string;
  intro: ReactNode;
  preferences: { label: string; href: string };
  closeLabel: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <SiteDialog
      open={open}
      onClose={onClose}
      labelledBy={id}
      closeLabel={closeLabel}
      returnFocus={trigger}
      bodyClass="info-dialog"
      footer={
        <div className="dialog-ways dialog-ways--stack">
          <a className="wide-button wide-button--outline" href={preferences.href}>
            {preferences.label}
          </a>
          <button type="button" className="wide-button" onClick={onClose}>
            {closeLabel}
          </button>
        </div>
      }
    >
      <h2 id={id}>{title}</h2>
      <p className="info-dialog__intro">{intro}</p>
      {children}
    </SiteDialog>
  );
}
