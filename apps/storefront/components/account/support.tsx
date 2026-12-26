'use client';

import { useAction } from '@repo/api-client/react';
import { type FormEvent, useState } from 'react';
import Field, { FieldError } from '@/components/auth/field';
import { useMine } from '@/lib/hooks/use-mine';
import { useOrderId, useQueryId } from '@/lib/hooks/use-query-id';
import { momentOf } from '@/lib/utils/dates';
import { Choices } from './ask';
import { Go, Trouble } from './pieces';

const TOPICS = [
  { value: 'ORDER', name: 'An order' },
  { value: 'DELIVERY', name: 'Delivery' },
  { value: 'PAYMENT', name: 'Payment' },
  { value: 'RETURN', name: 'A return or refund' },
  { value: 'PRODUCT', name: 'A product' },
  { value: 'OTHER', name: 'Something else' },
];
const STATUS: Record<string, string> = {
  OPEN: 'We’re on it',
  PENDING_CUSTOMER: 'Waiting for you',
  PENDING_INTERNAL: 'We’re on it',
  RESOLVED: 'Answered',
  CLOSED: 'Closed',
};
const LONGEST = 2000;

function Message({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error?: string | null | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-field__box auth-field__box--tall">
        <textarea
          id={id}
          maxLength={LONGEST}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {error && <FieldError id={id}>{error}</FieldError>}
    </div>
  );
}

function NewQuestion({ orderId }: { orderId: string | null }) {
  const { data: order } = useMine('getMyOrder', orderId ? { params: { orderId } } : null);
  const [topic, setTopic] = useState(TOPICS[0]!.value);
  const [typed, setTyped] = useState({ subject: '', message: '' });
  const [wrong, setWrong] = useState<{ subject?: string; message?: string }>({});
  const create = useAction('createSupportCase');
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const subject = typed.subject.trim();
    const message = typed.message.trim();
    const found = {
      ...(subject.length < 3 && { subject: 'Say in a few words what it’s about' }),
      ...(message.length < 5 && { message: 'Tell us a little more' }),
    };
    setWrong(found);
    if (Object.keys(found).length || create.busy) return;
    const done = await create.run({ body: { category: topic, subject, message, ...(orderId && { orderId }) } });
    if (done) window.location.href = `/myaccount/support/?case=${done.caseId}`;
  };
  return (
    <form className="ask-us" noValidate onSubmit={send}>
      {order && <p className="account-lead">About order {order.orderNo}</p>}
      <Choices name="topic" label="What is it about?" options={TOPICS} value={topic} onChange={setTopic} />
      <Field
        id="question-subject"
        label="In a few words"
        maxLength={120}
        value={typed.subject}
        error={wrong.subject}
        onChange={(e) => setTyped({ ...typed, subject: e.target.value })}
      />
      <Message
        id="question-message"
        label="Your question"
        value={typed.message}
        error={wrong.message}
        onChange={(message) => setTyped({ ...typed, message })}
      />
      {create.problem && (
        <p className="is-error" role="alert">
          {create.problem.message}
        </p>
      )}
      <Go type="submit" className="pill--key" disabled={create.busy}>
        {create.busy ? 'Sending' : 'Send'}
      </Go>
    </form>
  );
}

function Conversation({ caseId }: { caseId: string }) {
  const { data, problem, refresh } = useMine('getMySupportCase', { params: { caseId } }, { every: 15_000 });
  const [text, setText] = useState('');
  const reply = useAction('addSupportCaseMessage');
  if (!data) return problem ? <Trouble problem={problem} again={refresh} /> : <div className="account__reading" />;
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || reply.busy) return;
    if (await reply.run({ params: { caseId }, body: { body: text.trim() } })) setText('');
  };
  return (
    <article className="order" data-case={data.caseNo}>
      <a className="account-link" href="/myaccount/support/">
        All questions
      </a>
      <header className="order__head">
        <h2>{data.subject}</h2>
        <p>
          {STATUS[data.status]}, question {data.caseNo}
        </p>
      </header>
      <ul className="talk" role="list" aria-live="polite">
        {data.notes.map((note) => (
          <li key={note.noteId} data-from={note.authorKind === 'CUSTOMER' ? 'you' : 'us'}>
            <p>{note.body}</p>
            <span>
              {note.authorKind === 'CUSTOMER' ? 'You' : 'Customer care'}, {momentOf(note.createdAt)}
            </span>
          </li>
        ))}
      </ul>
      {data.status !== 'CLOSED' && (
        <form className="ask-us" noValidate onSubmit={send}>
          <Message id="reply" label="Your answer" value={text} error={reply.problem?.message} onChange={setText} />
          <Go type="submit" className="pill--key" disabled={reply.busy || !text.trim()}>
            {reply.busy ? 'Sending' : 'Send'}
          </Go>
        </form>
      )}
    </article>
  );
}

export default function Support() {
  const id = useQueryId('case');
  const orderId = useOrderId();
  const { data } = useMine('listMySupportCases', id ? null : {});
  if (id) return <Conversation caseId={id} />;
  return (
    <>
      <NewQuestion orderId={orderId} />
      {!!data?.items.length && (
        <section className="account__section">
          <h2 className="section-title">Your questions</h2>
          <ul className="account-rows" role="list">
            {data.items.map((c) => (
              <li key={c.caseId}>
                <a href={`/myaccount/support/?case=${c.caseId}`}>
                  <span>
                    <span className="account-rows__title">{c.subject}</span>{' '}
                    <span className="account-rows__line">{STATUS[c.status]}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
