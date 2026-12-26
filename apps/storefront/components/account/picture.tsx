'use client';

import { api, isProblem } from '@repo/api-client';
import { FACES, sendFace } from '@repo/api-client/files';
import { refreshAll } from '@repo/api-client/react';
import { useRef, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import { showToast } from '@/lib/client/toast';

/** The customer's own picture; until they set one, a plain sign for a person. */
export default function Picture({ picture }: { picture: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const change = async (file: File | null) => {
    setBusy(true);
    setWrong(null);
    try {
      const pictureId = file && (await sendFace(file, (body) => api('createMyPicture', { body })));
      await api('updateMe', { body: { pictureId } });
      refreshAll();
      showToast(file ? 'Your picture is saved' : 'Your picture is removed', undefined, true);
    } catch (error) {
      setWrong(isProblem(error) || error instanceof Error ? error.message : 'Something went wrong. Try again.');
    }
    setBusy(false);
  };
  return (
    <div className="own-face">
      <span className="own-face__picture" aria-hidden="true">
        {picture ? <img src={picture} alt="" /> : <Icon name="account" size="m" />}
      </span>
      <div className="own-face__ways">
        <button type="button" className="text-link" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? 'One moment…' : picture ? 'Change picture' : 'Add a picture'}
        </button>
        {picture && (
          <button type="button" className="text-link" disabled={busy} onClick={() => void change(null)}>
            Remove
          </button>
        )}
        {wrong && <p role="alert">{wrong}</p>}
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept={FACES.join(',')}
        aria-label="Your picture"
        onChange={(e) => {
          const [file] = e.target.files ?? [];
          if (file) void change(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}
