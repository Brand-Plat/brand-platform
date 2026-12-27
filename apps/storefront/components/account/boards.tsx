'use client';

import { useRef, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import CarouselHeading from '@/components/ui/carousel-heading';
import PillText from '@/components/ui/pill-text';
import SiteDialog from '@/components/ui/site-dialog';
import { BOARDS_CHANGED, myBoards } from '@/lib/client/my-boards';
import { useBrowserValue } from '@/lib/hooks/use-browser-value';
import { keyed } from '@/lib/utils/keyed';
import CreateBoard from './create-board';

export type Board = { name: string; line: string; href: string; pictures: string[] };

const FILTERS = ['All', 'Made by you', 'Following'];

/** Your boards: the ones saved with the account, then those made in this browser. Every one is your own, so "Following" has none. */
export default function Boards({ boards, newHref }: { boards: Board[]; newHref: string }) {
  const [filter, setFilter] = useState(FILTERS[0]);
  const [naming, setNaming] = useState(false);
  const create = useRef<HTMLButtonElement>(null);
  const [mine] = useBrowserValue(myBoards, BOARDS_CHANGED);
  const all = [...boards, ...(mine ?? []).map((name) => ({ name, line: 'Your board', href: newHref, pictures: [] }))];
  return (
    <section>
      <CarouselHeading
        title="Boards"
        subtitle="Keep your ideas together"
        info={false}
        action={
          <button
            ref={create}
            type="button"
            className="pill pill--small"
            aria-label="Create board"
            aria-haspopup="dialog"
            onClick={() => setNaming(true)}
          >
            <PillText>Create board</PillText>
            <span className="pill__arrow">
              <Icon name="plus" className="" />
            </span>
          </button>
        }
      />
      <SiteDialog open={naming} onClose={() => setNaming(false)} label="Name your board" returnFocus={create} raw>
        <CreateBoard onDone={() => setNaming(false)} />
      </SiteDialog>
      <div className="boards-filter">
        {FILTERS.map((name) => (
          <button
            key={name}
            type="button"
            className={`filter-chip${filter === name ? ' filter-chip--on' : ''}`}
            aria-current={filter === name || undefined}
            onClick={() => setFilter(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {filter === 'Following' ? (
        <p className="boards-none">You’re not following any boards yet. The ones below are a good place to start.</p>
      ) : (
        <ul className="your-boards" role="list">
          {keyed(all, (board) => board.name).map(({ key, item: board }) => (
            <li key={key}>
              <a href={board.href} aria-label={board.name}>
                <span className="your-boards__pictures">
                  {board.pictures.map((src) => (
                    <img key={src} src={src} alt="" />
                  ))}
                </span>
                <strong>{board.name}</strong>
                <span>{board.line}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
