'use client';

import { type FormEvent, useRef, useState } from 'react';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import { Icon } from '@/components/icons/icon';
import InfoIcon from '@/components/icons/info-icon';
import { keyed } from '@/lib/utils/keyed';

const SUGGESTIONS = [
  'I need waterproof trousers for children.',
  'Need a Gift Card?',
  'Help me with an order or return',
];
const ABOUT = '/faq/My-Account/how-does-the-fashion-assistant-work.html';
const NO_REPLY = 'The assistant can’t reply in this copy of the site.';

export default function Assistant({ name }: { name: string }) {
  const [text, setText] = useState('');
  const [sent, setSent] = useState<string[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const write = (value: string) => {
    setText(value);
    box.current?.focus();
  };
  const send = (event?: FormEvent) => {
    event?.preventDefault();
    if (!text.trim()) return;
    setSent([...sent, text.trim()]);
    write('');
  };
  return (
    <main id="main-content" className="assistant">
      <div className="assistant__panel">
        <div className="assistant__tools">
          <button
            type="button"
            className="pill pill--small pill--glass pill--plain"
            onClick={() => {
              setSent([]);
              write('');
            }}
          >
            Reset
          </button>
          <a href={ABOUT} aria-label="Information">
            <InfoIcon />
          </a>
        </div>
        <div className="assistant__talk" role="log" aria-label="Fashion assistant messages">
          <h1 className="display">
            <span>Hi {name}!</span> <span>What are you after?</span>
          </h1>
          <p>
            Got a fashion or beauty question? Need some good sportswear tips? There’s a lot we can chat about. Find out
            how I work in our <a href={ABOUT}>FAQs</a>.
          </p>
          {keyed(sent, (message) => message).map(({ key, item: message }) => (
            <div key={key} className="assistant__turn">
              <p>{message}</p>
              <p>{NO_REPLY}</p>
            </div>
          ))}
        </div>
        <div className="assistant__ways">
          {SUGGESTIONS.map((question) => (
            <button key={question} type="button" onClick={() => write(question)}>
              {question}
            </button>
          ))}
        </div>
        <form className="assistant__box" onSubmit={send}>
          <button type="button" className="round" aria-label="Upload image" onClick={() => file.current?.click()}>
            <Icon name="plus" className="" />
          </button>
          <input
            ref={file}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(event) => event.target.files?.[0] && write(`Find something like ${event.target.files[0].name}`)}
          />
          <textarea
            ref={box}
            rows={1}
            value={text}
            placeholder="Enter your message"
            aria-label="Chat."
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && !event.shiftKey && send(event)}
          />
          <button type="submit" className="round" aria-label="Send">
            <ArrowRightIcon className="" />
          </button>
        </form>
      </div>
    </main>
  );
}
