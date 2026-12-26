'use client';

import { useEffect, useRef, useState } from 'react';
import { useSiteCopy } from '@/components/site/site-copy';
import VisibilityInfoDialog, { type InfoSection, InfoSectionBlock } from '@/components/ui/visibility-info-dialog';

const OPENERS =
  'button[aria-label="How recommendations work"], button[aria-label="Information on how recommendations work"]';

const SEARCH: InfoSection = {
  icon: 'search',
  title: 'Search information',
  intro: 'We use a number of different factors to show you relevant results.',
  reasons: [],
};

export default function RecommendationsInfo({ search = false }: { search?: boolean }) {
  const info = useSiteCopy().recommendationsInfo;
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>(OPENERS) : null;
      if (!button) return;
      event.preventDefault();
      trigger.current = button;
      setOpen(true);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  useEffect(() => {
    if (!open) return;
    const button = trigger.current;
    button?.setAttribute('aria-expanded', 'true');
    return () => button?.setAttribute('aria-expanded', 'false');
  }, [open]);

  const sections = info.sections as InfoSection[];
  return (
    <VisibilityInfoDialog
      open={open}
      onClose={() => setOpen(false)}
      trigger={trigger}
      title={info.title}
      intro={info.intro}
      preferences={info.preferences}
      closeLabel={info.close}
    >
      {(search ? [SEARCH, ...sections] : sections).map((section) => (
        <InfoSectionBlock key={section.title} section={section} />
      ))}
    </VisibilityInfoDialog>
  );
}
