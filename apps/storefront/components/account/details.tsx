'use client';

import { api, isProblem } from '@repo/api-client';
import { refreshAll, useAction } from '@repo/api-client/react';
import { useRef, useState } from 'react';
import Field from '@/components/auth/field';
import PhoneCode, { type Proof } from '@/components/auth/phone-code';
import InfoIcon from '@/components/icons/info-icon';
import SiteDialog from '@/components/ui/site-dialog';
import { showToast } from '@/lib/client/toast';
import { useClickAway } from '@/lib/hooks/use-click-away';
import { useMine } from '@/lib/hooks/use-mine';
import { longDayOf } from '@/lib/utils/dates';
import Ask from './ask';
import Picture from './picture';
import { Go, Trouble } from './pieces';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function PhoneInfo({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useClickAway(box, open, () => setOpen(false));
  return (
    <span ref={box} className="account-info">
      <button type="button" aria-label="Info" aria-expanded={open} onClick={() => setOpen(!open)}>
        <InfoIcon />
      </button>
      {open && (
        <span role="dialog" className="pop account-info__pop">
          {text}
        </span>
      )}
    </span>
  );
}

function EditDetails({ name, email, onClose }: { name: string; email: string; onClose: () => void }) {
  const [typed, setTyped] = useState({ name, email });
  const [wrong, setWrong] = useState<{ name?: string; email?: string }>({});
  const save = useAction('updateMe');
  return (
    <Ask
      title="Your details"
      label="Save"
      busy={save.busy}
      problem={save.problem?.message}
      onClose={onClose}
      onYes={async () => {
        const next = { name: typed.name.trim(), email: typed.email.trim() };
        const found = {
          ...(next.name.length < 2 && { name: 'Enter your name' }),
          ...(next.email && !EMAIL.test(next.email) && { email: 'Enter an email address like name@example.com' }),
        };
        setWrong(found);
        if (Object.keys(found).length) return;
        if (!(await save.run({ body: { name: next.name, email: next.email || null } }))) return;
        showToast('Your details are up to date', undefined, true);
        onClose();
      }}
    >
      <Field
        id="details-name"
        name="name"
        label="Your name"
        autoComplete="name"
        maxLength={80}
        value={typed.name}
        error={wrong.name}
        onChange={(e) => setTyped({ ...typed, name: e.target.value })}
      />
      <Field
        id="details-email"
        name="email"
        type="email"
        label="Email address (optional)"
        autoComplete="email"
        value={typed.email}
        error={wrong.email}
        hint="For news and invoices. You sign in with your phone, not your email."
        onChange={(e) => setTyped({ ...typed, email: e.target.value })}
      />
    </Ask>
  );
}

const SHOWN = 3;

function ChangePhone({ now, onClose }: { now: string; onClose: () => void }) {
  const [old, setOld] = useState<Proof | null>(null);
  const change = async ({ challengeId, code, phone }: Proof) => {
    if (!old) return null;
    try {
      await api('createPhoneChange', {
        body: {
          newPhone: phone,
          newNumberChallengeId: challengeId,
          newNumberCode: code,
          stepUpChallengeId: old.challengeId,
          stepUpCode: old.code,
        },
      });
      refreshAll();
      showToast('Your new number is saved. For your safety, some things wait 24 hours.', undefined, true);
      onClose();
      return null;
    } catch (error) {
      return isProblem(error) ? error.message : 'Something went wrong. Try again.';
    }
  };
  return (
    <SiteDialog open onClose={onClose} label="Change your number" bodyClass="form-dialog">
      {old ? (
        <PhoneCode
          key="new"
          purpose="PHONE_CHANGE"
          title="Your new number"
          say="From now on you’ll sign in with this one."
          onCode={change}
        />
      ) : (
        <PhoneCode
          key="old"
          purpose="STEP_UP"
          title="First, your number now"
          say={`So we know it’s you, we’ll text a code to the number on your account, ${now}.`}
          check={(phone) => (phone.slice(-SHOWN) === now.slice(-SHOWN) ? null : `Your account’s number is ${now}`)}
          onCode={async (proof) => {
            setOld(proof);
            return null;
          }}
        />
      )}
    </SiteDialog>
  );
}

/** Name, email and mobile number. */
export default function Details({ phoneInfo }: { phoneInfo: string }) {
  const { data: me, problem, refresh } = useMine('getMe');
  const [open, setOpen] = useState<'details' | 'phone' | null>(null);
  if (!me) return problem ? <Trouble problem={problem} again={refresh} /> : <div className="account__reading" />;
  const close = () => setOpen(null);
  return (
    <div className="account-cards account-cards--details">
      <section className="account-card account-card--wide bitten">
        <Picture picture={me.picture} />
        <dl>
          <div>
            <dt>Name</dt>
            <dd>{me.name || 'Not added'}</dd>
          </div>
          <div>
            <dt>Email address</dt>
            <dd>{me.email || 'Not added'}</dd>
          </div>
          <div>
            <dt>With us since</dt>
            <dd>{longDayOf(me.createdAt)}</dd>
          </div>
        </dl>
        <div className="bite">
          <Go aria-label="Edit your details" onClick={() => setOpen('details')}>
            Edit
          </Go>
        </div>
      </section>
      <section className="account-card bitten">
        <dl>
          <div>
            <dt>
              Mobile number
              <PhoneInfo text={phoneInfo} />
            </dt>
            <dd>{me.phoneMasked}</dd>
          </div>
        </dl>
        <p className="account-card__note">You sign in with this number</p>
        <div className="bite">
          <Go aria-label="Change your mobile number" onClick={() => setOpen('phone')}>
            Edit
          </Go>
        </div>
      </section>
      {open === 'details' && <EditDetails name={me.name ?? ''} email={me.email ?? ''} onClose={close} />}
      {open === 'phone' && <ChangePhone now={me.phoneMasked} onClose={close} />}
    </div>
  );
}
