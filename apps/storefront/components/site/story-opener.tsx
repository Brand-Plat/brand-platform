'use client';

import { useEffect, useState } from 'react';
import StoryPlayer, { type RowStory } from '@/components/stories/story-player';
import type { StorySponsors } from '@/lib/data/types';

const CARD = "[data-scroll-id][aria-haspopup='dialog']";
const idOfSaved = (saved: ReadonlySet<string>, savedIds: readonly string[], entityId: string) => {
  const id = entityId.split(':').pop() ?? '';
  if (saved.has(id) || !savedIds.length) return id;
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return savedIds[h % savedIds.length];
};

function coverOf(card: Element) {
  const img = card.querySelector('img');
  const poster = card.querySelector('video')?.getAttribute('poster');
  const background = (card
    .querySelector<HTMLElement>("[style*='background-image']")
    ?.style.backgroundImage.match(/url\("?([^")]+)/) ?? [])[1];
  const src = img?.currentSrc || img?.getAttribute('src') || poster || background || '';
  return src.replace(/([?&])imwidth=\d+/, '$1imwidth=750');
}

type Open = { key: number; row: RowStory[]; start: number; carousel: string; phone: boolean };

export default function StoryOpener({ savedIds, sponsors }: { savedIds: string[]; sponsors: StorySponsors }) {
  const [open, setOpen] = useState<Open | null>(null);

  useEffect(() => {
    const saved = new Set(savedIds);
    const idOf = (entityId: string) => idOfSaved(saved, savedIds, entityId);
    const openFrom = (card: Element) => {
      const [block, entityId] = (card.getAttribute('data-scroll-id') ?? '').split('__');
      if (!entityId || !saved.has(idOf(entityId)!)) return false;
      const seen = new Set<string>();
      const row: RowStory[] = [];
      for (const c of document.querySelectorAll(`[data-scroll-id^="${CSS.escape(block!)}__"]`)) {
        const e = c.getAttribute('data-scroll-id')!.split('__')[1]!;
        const id = idOf(e)!;
        if (seen.has(id) || !saved.has(id)) continue;
        seen.add(id);
        row.push({ id, entityId: e, cover: coverOf(c) });
      }
      const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
      const phone = nav.userAgentData?.mobile ?? /Mobi|Android|iPhone/.test(navigator.userAgent);
      setOpen({
        key: Date.now(),
        row,
        start: Math.max(
          0,
          row.findIndex((s) => s.id === idOf(entityId)),
        ),
        carousel: block!,
        phone,
      });
      return true;
    };
    const onClick = (e: MouseEvent) => {
      const card = (e.target as Element).closest?.(CARD);
      if (card && openFrom(card)) e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = (e.target as Element).closest?.(CARD);
      if (card && openFrom(card)) e.preventDefault();
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    const url = new URL(window.location.href);
    const sid = url.searchParams.get('sid');
    const cid = url.searchParams.get('cid') ?? '';
    if (sid) {
      for (const k of ['cid', 'sid', 'slid', 'cur']) url.searchParams.delete(k);
      window.history.replaceState(window.history.state, '', url);
      const cards = [...document.querySelectorAll(CARD)].filter(
        (c) =>
          (c.getAttribute('data-scroll-id') ?? '').endsWith(`__${sid}`) ||
          idOf((c.getAttribute('data-scroll-id') ?? '').split('__')[1] ?? '') === idOf(sid),
      );
      const card = cards.find((c) => c.getAttribute('data-scroll-id')!.startsWith(`${cid}__`)) ?? cards[0];
      if (card) openFrom(card);
    }
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [savedIds]);

  if (!open) return null;
  const { key, ...props } = open;
  return <StoryPlayer key={key} {...props} sponsors={sponsors} onClose={() => setOpen(null)} />;
}
