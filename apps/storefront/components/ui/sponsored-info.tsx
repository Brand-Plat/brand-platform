'use client';

import { type ReactNode, type RefObject, useRef, useState } from 'react';
import { useSiteCopy } from '@/components/site/site-copy';
import VisibilityInfoDialog, { InfoSectionBlock } from '@/components/ui/visibility-info-dialog';

/** The dialog itself, for a sponsor; `trigger` is the button focus returns to. */
export function SponsoredDialog({
  open,
  onClose,
  trigger,
  sponsor,
}: {
  open: boolean;
  onClose: () => void;
  trigger: RefObject<HTMLElement | null>;
  sponsor?: string | undefined;
}) {
  const info = useSiteCopy().sponsoredInfo;
  return (
    <VisibilityInfoDialog
      open={open}
      onClose={onClose}
      trigger={trigger}
      title={info.title}
      intro={
        <>
          {info.intro}
          <strong>{sponsor ?? info.sponsor}</strong>
          {info.outro}
        </>
      }
      preferences={info.preferences}
      closeLabel={info.close}
    >
      <InfoSectionBlock
        section={{ icon: 'basic', title: info.basicTitle, intro: info.basicIntro, reasons: info.reasons }}
      />
    </VisibilityInfoDialog>
  );
}

/** The "Sponsored" label of a story, which opens that dialog. */
export default function SponsoredInfo({ children, sponsor }: { children: ReactNode; sponsor?: string | undefined }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={trigger}
        className="sponsored-label"
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      <SponsoredDialog open={open} onClose={() => setOpen(false)} trigger={trigger} sponsor={sponsor} />
    </>
  );
}
