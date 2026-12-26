'use client';

import { type FormEvent, useId, useState } from 'react';
import { FieldError } from '@/components/auth/field';
import { addMyBoard } from '@/lib/client/my-boards';
import { focusFirst } from '@/lib/utils/focus-first';

const SHORTEST = 3;
const LONGEST = 37;
const TOO_SHORT = `Board name must be at least ${SHORTEST} characters`;
const TOO_LONG = 'Character limit reached';

/** "Name your board": what fills a dialog (SiteDialog, raw) that makes a board. */
export default function CreateBoard({ onDone }: { onDone: () => void }) {
  const id = useId();
  const [name, setName] = useState('');
  const [tooShort, setTooShort] = useState(false);
  const tooLong = name.length > LONGEST;
  const problem = tooLong ? TOO_LONG : tooShort ? TOO_SHORT : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (tooLong) return;
    if (name.trim().length < SHORTEST) return setTooShort(true);
    addMyBoard(name.trim());
    onDone();
  };

  return (
    <form className="dialog-form" noValidate onSubmit={submit}>
      <div className="dialog__body board-name">
        <label htmlFor={id}>Name your board</label>
        <p className="board-name__count" id={`${id}-count`} data-over={tooLong || undefined}>
          {name.length} / {LONGEST} characters
        </p>
        <textarea
          ref={focusFirst}
          id={id}
          rows={4}
          value={name}
          placeholder="Name your board"
          data-testid="board_name_input"
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-error` : `${id}-count`}
          onChange={(event) => {
            setName(event.target.value.replace(/\n/g, ' '));
            setTooShort(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }}
        />
        {problem && <FieldError id={id}>{problem}</FieldError>}
      </div>
      <div className="dialog__foot dialog-ways">
        <button type="button" className="wide-button wide-button--outline" onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className="wide-button" disabled={name.length < SHORTEST || tooLong}>
          Create board
        </button>
      </div>
    </form>
  );
}
