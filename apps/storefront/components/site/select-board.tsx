'use client';

import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import CreateBoard from '@/components/account/create-board';
import { SAVED_BOARD } from '@/components/account/saved-board';
import { Icon } from '@/components/icons/icon';
import SiteDialog from '@/components/ui/site-dialog';
import { OPEN_SELECT_BOARD } from '@/lib/client/account-dialog-events';
import { boardsOf, setBoards } from '@/lib/client/favourites';
import { myBoards } from '@/lib/client/my-boards';
import { showToast } from '@/lib/client/toast';
import { focusFirst } from '@/lib/utils/focus-first';
import { keyed } from '@/lib/utils/keyed';

function BoardPicker({ item, onCreate, onDone }: { item: string; onCreate: () => void; onDone: () => void }) {
  const title = useId();
  const [boards] = useState(() => [...myBoards().map((name) => ({ name, pictures: [] as string[] })), SAVED_BOARD]);
  const [chosen, setChosen] = useState(() => boardsOf(item));

  const save = (event: FormEvent) => {
    event.preventDefault();
    setBoards(item, chosen);
    onDone();
    showToast(
      chosen.length === 1 ? `Added to ${chosen[0]}` : 'Added to your boards',
      { label: 'See boards', href: '/myprofile/' },
      true,
    );
  };

  return (
    <form className="dialog-form" onSubmit={save}>
      <div className="dialog__body">
        <h2 ref={focusFirst} id={title} tabIndex={-1} className="dialog-title">
          Select a board
        </h2>
        <ul className="board-choice" role="list" aria-labelledby={title}>
          {keyed(boards, (board) => board.name).map(({ key, item: { name, pictures } }) => (
            <li key={key}>
              <label>
                <span className="board-choice__pictures">
                  {pictures.length ? pictures.map((src) => <img key={src} src={src} alt="" />) : <Icon name="board" />}
                </span>
                <span className="board-choice__name">{name}</span>
                <span className="board-choice__box">
                  <input
                    type="checkbox"
                    checked={chosen.includes(name)}
                    onChange={(event) =>
                      setChosen(event.target.checked ? [...chosen, name] : chosen.filter((n) => n !== name))
                    }
                  />
                  <Icon name="tick" />
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <div className="dialog__foot dialog-ways">
        <button type="button" className="wide-button wide-button--outline" onClick={onCreate}>
          Create new board
        </button>
        <button type="submit" className="wide-button" disabled={!chosen.length}>
          Done
        </button>
      </div>
    </form>
  );
}

/** "Select a board" for a favourite, on any page: opens when OPEN_SELECT_BOARD is sent to the window. */
export default function SelectBoard() {
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState('');
  const [naming, setNaming] = useState(false);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const { item, returnTo } = (event as CustomEvent<{ item: string; returnTo?: HTMLElement }>).detail;
      opener.current = returnTo ?? null;
      setItem(item);
      setNaming(false);
      setOpen(true);
    };
    window.addEventListener(OPEN_SELECT_BOARD, onOpen);
    return () => window.removeEventListener(OPEN_SELECT_BOARD, onOpen);
  }, []);

  const close = () => setOpen(false);
  return (
    <SiteDialog
      open={open}
      onClose={close}
      label={naming ? 'Name your board' : 'Select a board'}
      returnFocus={opener}
      raw
    >
      {naming ? (
        <CreateBoard onDone={close} />
      ) : (
        <BoardPicker key={item} item={item} onCreate={() => setNaming(true)} onDone={close} />
      )}
    </SiteDialog>
  );
}
