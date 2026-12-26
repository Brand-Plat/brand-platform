function stopsOf(list: HTMLElement) {
  const cards = [...list.children] as HTMLElement[];
  const start = cards[0]?.offsetLeft ?? 0;
  return cards.map((card) => ({ at: card.offsetLeft - start, width: card.offsetWidth }));
}

function roomOf(list: HTMLElement) {
  const { paddingLeft, paddingRight } = getComputedStyle(list);
  return list.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
}

/** Whether a card is still cut off at the list's right edge. A sliver doesn't count. */
export function moreAfter(list: HTMLElement): boolean {
  const last = stopsOf(list).at(-1);
  return !!last && last.at + last.width - 4 > list.scrollLeft + roomOf(list);
}

/** Moves the list by the cards that fit in it, back (-1) or on (1). */
export function slideList(list: HTMLElement, direction: number) {
  const stops = stopsOf(list);
  if (!stops.length) return;
  const room = roomOf(list);
  const goal = list.scrollLeft + direction * room;
  const before = stops.filter((s) => s.at < list.scrollLeft - 4).at(-1);
  const end = before ? before.at + before.width : 0;
  const next =
    direction > 0
      ? stops.find((s) => s.at + s.width - 4 > list.scrollLeft + room)
      : stops.find((s) => s.at >= end - room - 4);
  list.scrollTo({ left: Math.max(0, next?.at ?? goal), behavior: 'smooth' });
}
