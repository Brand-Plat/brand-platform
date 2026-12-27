'use client';

import { type FormEvent, useId, useRef, useState } from 'react';
import ChevronDownIcon from '@/components/icons/chevron-down-icon';
import { Icon } from '@/components/icons/icon';
import type { ProductSize } from '@/components/product/types';
import RoundButton from '@/components/ui/round-button';
import { addToBag } from '@/lib/client/bag';

type Question = 'brand' | 'size';
const QUESTIONS: Record<Question, { label: string; prompt: string; title: string }> = {
  brand: { label: 'Brand', prompt: 'Who makes it?', title: 'Select a brand' },
  size: { label: 'Size', prompt: 'What size does it say?', title: 'Select a size' },
};

function Answers({
  title,
  options,
  chosen,
  search,
  onChoose,
  onBack,
}: {
  title: string;
  options: string[];
  chosen: string | undefined;
  search: boolean;
  onChoose: (option: string) => void;
  onBack: () => void;
}) {
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLowerCase();
  const found = options.filter((option) => option.toLowerCase().includes(wanted));
  return (
    <div className="size-finder size-finder--answers">
      <div className="size-finder__head">
        <RoundButton icon="arrowLeft" label="Back" autoFocus={!search} onClick={onBack} />
        <h2 className="product-title">{title}</h2>
      </div>
      {search && (
        <label className="size-finder__search">
          <Icon name="search" size="m" />
          <input
            type="search"
            autoComplete="off"
            // biome-ignore lint/a11y/noAutofocus: the customer has just opened this question, which took away the button they pressed.
            autoFocus
            placeholder="Search brand"
            aria-label="Search brand"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      )}
      <ul className="size-rows" role="list" aria-label={title}>
        {found.map((option) => (
          <li key={option}>
            <button type="button" aria-pressed={option === chosen} onClick={() => onChoose(option)}>
              {option}
              {option === chosen && <Icon name="tick" size="m" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Recommended({ size, onClose }: { size: ProductSize; onClose: () => void }) {
  const added = useRef(false);
  const add = () => {
    if (added.current) return;
    added.current = true;
    void addToBag({ href: window.location.pathname, size: size.label });
    onClose();
  };
  return (
    <div className="size-finder">
      <h2 className="product-title">Recommended size</h2>
      <p>
        <strong>{size.label}</strong>
        {size.available
          ? 'The same size as the item you told us about. Brands differ, so check the size guide too.'
          : 'This would be your size, but it has sold out.'}
      </p>
      {size.available ? (
        <button className="wide-button" type="button" onClick={add}>
          Add size {size.label} to bag
        </button>
      ) : (
        <button className="wide-button wide-button--outline" type="button" onClick={onClose}>
          Continue shopping
        </button>
      )}
    </div>
  );
}

export function SizeRecommendation({
  brands,
  sizes,
  onClose,
}: {
  brands: string[];
  sizes: ProductSize[];
  onClose: () => void;
}) {
  const id = useId();
  const [answers, setAnswers] = useState<Partial<Record<Question, string>>>({});
  const [asking, setAsking] = useState<Question | null>(null);
  const [result, setResult] = useState<ProductSize | null>(null);
  const last = useRef<Question | null>(null);

  const ask = (question: Question) => {
    last.current = question;
    setAsking(question);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const missing = (['brand', 'size'] as const).find((question) => !answers[question]);
    if (missing) document.getElementById(`${id}-${missing}`)?.focus();
    else setResult(sizes.find((size) => size.label === answers.size) ?? null);
  };

  if (result) return <Recommended size={result} onClose={onClose} />;
  if (asking)
    return (
      <Answers
        title={QUESTIONS[asking].title}
        options={asking === 'brand' ? brands : sizes.map((size) => size.label)}
        chosen={answers[asking]}
        search={asking === 'brand'}
        onChoose={(option) => {
          setAnswers({ ...answers, [asking]: option });
          setAsking(null);
        }}
        onBack={() => setAsking(null)}
      />
    );
  return (
    <form className="size-finder" aria-labelledby={`${id}-title`} onSubmit={submit}>
      <h2 className="product-title" id={`${id}-title`}>
        Which size should I take?
      </h2>
      <p>
        Think of something you own that sits just right. Give us its brand and size, and we’ll look for that size here.
      </p>
      <div className="size-finder__questions">
        {(['brand', 'size'] as const).map((question) => (
          <div key={question} className="size-field">
            <label className="size-field__label" htmlFor={`${id}-${question}`}>
              {QUESTIONS[question].label}
            </label>
            <button
              id={`${id}-${question}`}
              type="button"
              className="size-field__box"
              // biome-ignore lint/a11y/noAutofocus: gives the focus back to the question the customer has just answered or left.
              autoFocus={question === last.current}
              onClick={() => ask(question)}
            >
              <span>{answers[question] ?? QUESTIONS[question].prompt}</span>
              <ChevronDownIcon />
            </button>
          </div>
        ))}
      </div>
      <button className="wide-button" type="submit">
        Suggest my size
      </button>
    </form>
  );
}
