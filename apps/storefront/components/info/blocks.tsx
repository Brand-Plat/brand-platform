import { createElement } from 'react';
import { Go } from '@/components/account/pieces';
import CarouselHeading from '@/components/ui/carousel-heading';
import ProductCard from '@/components/ui/product-card';
import { toCard } from '@/lib/data/collections';
import type { ContentBlock } from '@/lib/data/info-types';
import { siteHref } from '@/lib/data/links';
import { allProducts } from '@/lib/data/listings';
import { slugOf } from '@/lib/data/live';
import { lookCards } from '@/lib/data/new-looks';
import { keyed, upTo } from '@/lib/utils/keyed';
import RichText, { buttonIn } from './rich-text';

const textOf = (value: unknown) => (typeof value === 'string' ? value : '');
const listOf = (value: unknown) => (Array.isArray(value) ? value.map(textOf).filter(Boolean) : []);

/** A heading's anchor: "3.4 Handing over your parcel" is "3-4-handing-over-your-parcel". */
export const anchorOf = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function Heading({ data }: { data: ContentBlock['data'] }) {
  const text = textOf(data.text);
  if (data.size === 'small') return <h3 id={anchorOf(text)}>{text}</h3>;
  return (
    <h2 id={anchorOf(text)} className={data.size === 'part' ? 'prose__part' : undefined}>
      {text}
    </h2>
  );
}

function Text({ data }: { data: ContentBlock['data'] }) {
  const text = textOf(data.text);
  const button = buttonIn(text);
  if (button) return <Go href={button.href}>{button.text}</Go>;
  return (
    <p>
      <RichText>{text}</RichText>
    </p>
  );
}

function List({ data }: { data: ContentBlock['data'] }) {
  const items = listOf(data.items).map((item) => (
    <li key={item}>
      <RichText>{item}</RichText>
    </li>
  ));
  return data.numbered ? <ol>{items}</ol> : <ul>{items}</ul>;
}

function Table({ data }: { data: ContentBlock['data'] }) {
  const [head = [], ...rows] = (Array.isArray(data.rows) ? data.rows : []) as string[][];
  return (
    <div className="prose__table">
      <table>
        <thead>
          <tr>
            {keyed(head, (cell) => cell).map(({ key, item: cell }) => (
              <th key={key} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.join('|')}>
              {upTo(row.length).map((column) => (
                <td key={column} data-label={head[column] || undefined}>
                  <RichText>{row[column]!}</RichText>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Questions({ data }: { data: ContentBlock['data'] }) {
  const items = (Array.isArray(data.items) ? data.items : []) as { question?: string; answer?: string }[];
  return items.map((item) => (
    <details key={item.question}>
      <summary>
        <h3>{item.question}</h3>
      </summary>
      <p>
        <RichText>{textOf(item.answer)}</RichText>
      </p>
    </details>
  ));
}

export function Banner({ data, line }: { data: ContentBlock['data']; line?: string | null }) {
  const picture = textOf(data.url);
  return (
    <section className={`sky-panel bitten call-panel${picture ? ' call-panel--picture' : ''}`}>
      {picture && <img src={picture} alt="" />}
      <div className="sky-panel__words">
        <h2 className="display">{textOf(data.title)}</h2>
        {line && <p>{line}</p>}
      </div>
      <div className="bite bite--left">
        <Go className="pill--key" href={siteHref(textOf(data.href) || '/women-home')}>
          Discover
        </Go>
      </div>
    </section>
  );
}

function Products({ data }: { data: ContentBlock['data'] }) {
  const all = new Map(allProducts().map((p) => [p.slug, p]));
  const cards = listOf(data.variantIds).flatMap((id) => all.get(slugOf(id) ?? '') ?? []);
  if (!cards.length) return null;
  return (
    <section className="content-row">
      <CarouselHeading title={textOf(data.title)} subtitle={null} info={false} />
      <ul className="content-row__cards" role="list">
        {cards.map((p) => (
          <li key={p.slug}>
            <ProductCard product={toCard(p)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Looks({ data }: { data: ContentBlock['data'] }) {
  const looks = await lookCards(listOf(data.lookIds));
  if (!looks.length) return null;
  return (
    <section className="content-row">
      <CarouselHeading title={textOf(data.title)} subtitle={null} info={false} />
      <ul className="content-row__cards" role="list">
        {looks.map((look) => (
          <li key={look.href}>
            <a className="content-look" href={look.href}>
              <img src={look.image} alt="" loading="lazy" />
              <span>{look.title}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

const Picture = ({ data }: { data: ContentBlock['data'] }) =>
  textOf(data.url) ? <img src={textOf(data.url)} alt={textOf(data.alt)} loading="lazy" /> : null;

const KINDS: Record<string, (props: { data: ContentBlock['data'] }) => React.ReactNode | Promise<React.ReactNode>> = {
  heading: Heading,
  text: Text,
  list: List,
  table: Table,
  questions: Questions,
  image: Picture,
  banner: Banner,
  products: Products,
  looks: Looks,
};

/** Blocks that run across the page, not in the column of text. */
export const isWide = (block: ContentBlock) => ['banner', 'products', 'looks'].includes(block.blockType);

export default function Blocks({ blocks }: { blocks: ContentBlock[] }) {
  return blocks.map(({ blockType, data }, i) => {
    const block = KINDS[blockType];
    return block ? createElement(block, { key: i, data }) : null;
  });
}
