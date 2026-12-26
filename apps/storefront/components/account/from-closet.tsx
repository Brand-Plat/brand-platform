'use client';

import { type ReactNode, useId, useRef, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import RoundButton from '@/components/ui/round-button';
import SiteDialog from '@/components/ui/site-dialog';
import { focusFirst } from '@/lib/utils/focus-first';
import { Go } from './pieces';

const GROUPS = { women: 'Women’s', men: 'Men’s' };
const AREAS = {
  tops: { name: 'Tops', line: 'T-shirts, jackets, coats, sweatshirts, shirts, sports shirts' },
  bottoms: { name: 'Bottoms', line: 'Trousers, jeans, shorts, sports tights, sports trousers, sports shorts' },
  shoes: { name: 'Shoes', line: 'Boots, sneakers, sandals' },
};
type Group = keyof typeof GROUPS;
type Area = keyof typeof AREAS;

export type ClosetChoices = {
  kinds: Record<Group, Record<Area, string[]>>;
  brands: { popular: string[]; all: string[] };
  sizes: { clothing: { title: string; sizes: string[] }[]; shoes: { title: string; sizes: string[] }[] };
};

const STEPS = ['start', 'area', 'kind', 'brand', 'size', 'check'] as const;
type Step = (typeof STEPS)[number];
type Item = { group: Group | null; area: Area; kind: string; brand: string; size: string };
const NOTHING: Item = { group: null, area: 'tops', kind: '', brand: '', size: '' };

const STORE = 'closet';
function keep({ group, area, kind, brand, size }: Item) {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    const item = { gender: group, category: area, kind, brand, size };
    localStorage.setItem(STORE, JSON.stringify([item, ...(Array.isArray(kept) ? kept : [])]));
  } catch {}
}

function Answers({ rows, onPick }: { rows: { name: string; line?: string }[]; onPick: (name: string) => void }) {
  return (
    <ul className="size-rows closet__rows" role="list">
      {rows.map(({ name, line }) => (
        <li key={name}>
          <button type="button" onClick={() => onPick(name)}>
            <span>
              <strong>{name}</strong>
              {line && <small>{line}</small>}
            </span>
            <Icon name="chevronRight" size="m" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Brands({ brands, onPick }: { brands: ClosetChoices['brands']; onPick: (name: string) => void }) {
  const id = useId();
  const [text, setText] = useState('');
  const typed = text.trim().toLowerCase();
  const lists = [
    { title: 'Popular brands', names: brands.popular },
    { title: 'All brands', names: brands.all },
  ]
    .map(({ title, names }) => ({ title, names: names.filter((name) => name.toLowerCase().includes(typed)) }))
    .filter(({ names }) => names.length);
  return (
    <>
      <div className="closet__search">
        <label htmlFor={id}>Brand</label>
        <div className="search-field">
          <input
            id={id}
            type="text"
            value={text}
            placeholder="type brand"
            onChange={(event) => setText(event.target.value)}
          />
        </div>
      </div>
      {lists.map(({ title, names }) => (
        <section key={title} className="closet__brands">
          <h3 className="list-bar">{title}</h3>
          <ul className="size-rows closet__rows" role="list">
            {names.map((name) => (
              <li key={name}>
                <button type="button" onClick={() => onPick(name)}>
                  {name}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p role="status">
        {!lists.length && 'We can’t find this brand in our catalog. Check for typos or choose a brand from the list.'}
      </p>
    </>
  );
}

function Steps({ kinds, brands, sizes, onClose }: ClosetChoices & { onClose: () => void }) {
  const [step, setStep] = useState<Step>('start');
  const [item, setItem] = useState(NOTHING);
  const at = STEPS.indexOf(step);
  const answer = (part: Partial<Item>, next: Step) => {
    setItem({ ...item, ...part });
    setStep(next);
  };
  const noun = item.kind === 'Shirts' ? 'shirt' : 'item';

  const steps: Record<Step, () => { title: string; content: ReactNode; foot?: ReactNode }> = {
    start: () => ({
      title: 'What’s in your closet that fits?',
      content: <p className="dialog-title">Tell us about it to get size recommendations</p>,
      foot: (
        <button type="button" className="wide-button" onClick={() => setStep('area')}>
          Add an item
        </button>
      ),
    }),
    area: () => ({
      title: 'What type of item?',
      content: (
        <>
          <fieldset className="closet__groups">
            <legend className="brand-sr-only">Whose is it?</legend>
            {(Object.keys(GROUPS) as Group[]).map((group) => (
              <label key={group}>
                <input
                  type="radio"
                  name="closet-group"
                  checked={item.group === group}
                  onChange={() => setItem({ ...item, group })}
                />
                {GROUPS[group]}
              </label>
            ))}
          </fieldset>
          {item.group && (
            <Answers
              rows={Object.values(AREAS)}
              onPick={(name) =>
                answer({ area: (Object.keys(AREAS) as Area[]).find((area) => AREAS[area].name === name)! }, 'kind')
              }
            />
          )}
        </>
      ),
    }),
    kind: () => {
      const group = item.group ?? 'women';
      return {
        title: `${GROUPS[group]} ${item.area}`,
        content: (
          <Answers
            rows={kinds[group][item.area].map((name) => ({ name }))}
            onPick={(kind) => answer({ kind }, 'brand')}
          />
        ),
      };
    },
    brand: () => ({
      title: 'Which brand?',
      content: <Brands brands={brands} onPick={(brand) => answer({ brand }, 'size')} />,
    }),
    size: () => ({
      title: 'Which size?',
      content: sizes[item.area === 'shoes' ? 'shoes' : 'clothing'].map(({ title, sizes }) => (
        <section key={title} className="closet__sizes">
          <h3>{title}</h3>
          <ul role="list">
            {sizes.map((size) => (
              <li key={size}>
                <button type="button" onClick={() => answer({ size }, 'check')}>
                  {size}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )),
    }),
    check: () => ({
      title: `Your ${noun}`,
      content: (
        <dl className="closet__check">
          {(
            [
              [`Your ${noun} is`, item.brand, 'brand'],
              ['in size', item.size, 'size'],
            ] as const
          ).map(([question, value, part]) => (
            <div key={part}>
              <dt>{question}</dt>
              <dd>
                <span className="dialog-title">{value}</span>
                <RoundButton icon="edit" label={`Edit ${part}`} onClick={() => setStep(part)} />
              </dd>
            </div>
          ))}
        </dl>
      ),
      foot: (
        <button
          type="button"
          className="wide-button"
          onClick={() => {
            keep(item);
            onClose();
          }}
        >
          Save {noun}
        </button>
      ),
    }),
  };
  const { title, content, foot } = steps[step]();

  return (
    <>
      <div className="closet__top">
        {at > 0 && (
          <>
            <RoundButton icon="arrowLeft" label="Back" onClick={() => setStep(STEPS[at - 1]!)} />
            <div
              className="closet__progress"
              role="progressbar"
              aria-label="Progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={at * 20}
              style={{ ['--done' as string]: `${at * 20}%` }}
            />
          </>
        )}
      </div>
      <div key={step} className="dialog__body closet">
        <h2 ref={focusFirst} tabIndex={-1} className={step === 'check' ? 'brand-sr-only' : 'dialog-title'}>
          {title}
        </h2>
        {content}
      </div>
      {foot && <div className="dialog__foot dialog-ways dialog-ways--one">{foot}</div>}
    </>
  );
}

/** The button of the "From your closet" card, and the dialog it opens. */
export default function FromCloset(choices: ClosetChoices) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  return (
    <>
      <Go ref={button} aria-label="From your closet" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Add an item
      </Go>
      <SiteDialog open={open} onClose={close} label="From your closet" returnFocus={button} raw>
        <Steps {...choices} onClose={close} />
      </SiteDialog>
    </>
  );
}
