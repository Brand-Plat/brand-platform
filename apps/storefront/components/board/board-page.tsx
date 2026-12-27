import '@/styles/board.css';
import BoardActions from '@/components/board/board-actions';
import BoardFilters from '@/components/board/board-filters';
import BoardFiltersPhone from '@/components/board/board-filters-phone';
import BoardFollowTip from '@/components/board/board-follow-tip';
import { type BoardCard, BoardCount, BoardGrid, BoardList } from '@/components/board/board-items';
import BoardViewSwitch from '@/components/board/board-view-switch';
import { Opener } from '@/components/board/opener';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import HeartIcon from '@/components/icons/heart-icon';
import { Icon } from '@/components/icons/icon';
import InfoIcon from '@/components/icons/info-icon';
import type { ProductMedium } from '@/components/product/types';
import Carousel from '@/components/ui/carousel';
import PillText from '@/components/ui/pill-text';
import type { Board, BoardItem } from '@/lib/data/types';
import { similarItemsHref } from '@/lib/utils/paths';

const RECOMMENDATIONS = 'Information on how recommendations work';

function Head({ board }: { board: Board }) {
  const { owner } = board;
  return (
    <header className="board__head">
      <div>
        <button type="button" className="board__back" aria-label="Back icon">
          <Icon name="arrowLeft" />
          <span>Back</span>
        </button>
        <h1 className="page-hero__title">{board.title}</h1>
        <p className="board__line">
          {board.description && <span>{board.description}</span>}
          <a className="board__owner" href={owner.href ?? undefined} aria-label={`Check more ${owner.name} boards`}>
            {owner.avatar && <img src={owner.avatar} alt="" />}
            <span>By {owner.name}</span>
          </a>
        </p>
      </div>
      <div className="board__actions" data-testid="header-top-action-bar">
        <button type="button" className="round round--quiet" aria-label="Share board button">
          <Icon name="share" />
        </button>
        <Opener
          opens="board-menu"
          className="round round--quiet"
          aria-label="Open menu"
          data-testid="open-menu-button-web"
        >
          <Icon name="more" />
        </Opener>
        {board.id !== 'favorites' && (
          <>
            <button type="button" className="pill" aria-label="Follow board">
              <PillText>Follow</PillText>
              <span className="pill__arrow">
                <Icon name="plus" />
              </span>
            </button>
            <BoardFollowTip owner={owner.name} />
          </>
        )}
      </div>
    </header>
  );
}

function Selected({ item, gallery }: { item: BoardItem; gallery: ProductMedium[] }) {
  const saved = gallery
    .filter((m): m is Extract<ProductMedium, { type: 'image' }> => m.type === 'image')
    .map((m) => ({ src: m.image, alt: m.alt }));
  const pictures = saved.length ? saved : item.image ? [item.image] : [];
  return (
    <section
      aria-label="Selected item details"
      className="board-item"
      data-card-type="media"
      id={`board-item-${item.key}`}
    >
      <div className="board-item__pictures bitten">
        <Carousel className="board-item__carousel">
          <ul role="list">
            {pictures.map((p) => (
              <li key={p.src}>
                <img draggable="false" alt={p.alt} src={p.src} />
              </li>
            ))}
          </ul>
        </Carousel>
        {item.flags.length > 0 && (
          <ul className="board-item__flags" role="list">
            {item.flags.map((flag) => (
              <li key={flag.label} className={flag.kind === 'DEAL' || flag.kind === 'SALE' ? 'is-sale' : undefined}>
                {flag.label}
              </li>
            ))}
          </ul>
        )}
        <div className="bite">
          <a className="pill" href={item.href}>
            <PillText>View product</PillText>
            <span className="pill__arrow">
              <ArrowRightIcon />
            </span>
          </a>
        </div>
      </div>
      <div className="board-item__foot">
        <div>
          <h2>{item.brand}</h2>
          <p>{item.name}</p>
          <p className="board-item__price">
            {item.price.map((part) => (
              <span key={part.text} className={part.strike ? 'is-struck' : part.sale ? 'is-sale' : undefined}>
                {part.text.trim()}
              </span>
            ))}
          </p>
        </div>
        <div className="board-item__buttons" id="buttons-block">
          <a className="round round--quiet" href={similarItemsHref(item.sku)} aria-label="Similar items">
            <Icon name="similar" />
          </a>
          <button className="round round--quiet" type="button" aria-label="Add to favourites">
            <HeartIcon />
          </button>
          <Opener
            opens="item-menu"
            item={item.key}
            className="round round--quiet"
            aria-label="Open menu"
            data-testid="open-menu-button-web"
          >
            <Icon name="more" />
          </Opener>
          <button className="round" type="button" aria-label="Add to bag" data-board-item={item.key}>
            <Icon name="bag" />
          </button>
        </div>
      </div>
    </section>
  );
}

const brandsOf = (board: Board) =>
  [...new Set(board.items.map((i) => i.brand))].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));

export default function BoardPage({
  board,
  selected,
  gallery,
  phone,
  list,
}: {
  board: Board;
  selected: BoardItem | null;
  gallery: ProductMedium[];
  phone: boolean;
  list: boolean;
}) {
  const cards: BoardCard[] = board.items.map(
    ({ key, sku, href, brand, name, colour, image, flags, price, video, sale, category }) => ({
      key,
      sku,
      href,
      brand,
      name:
        colour && name.toLowerCase().endsWith(` - ${colour.toLowerCase()}`)
          ? name.slice(0, -(colour.length + 3))
          : name,
      image,
      flags,
      price,
      video,
      sale,
      category,
    }),
  );
  const shown = phone || list ? null : selected;
  return (
    <main id="main-content" tabIndex={-1} className="board">
      <Head board={board} />
      <div className="board__bar">
        {!phone && <BoardFilters filters={board.filters} brands={brandsOf(board)} />}
        <div className="board__facts">
          <p>
            <BoardCount items={cards} />
            {board.updated && <span>{board.updated}</span>}
          </p>
          {!phone && <BoardViewSwitch path={board.path} list={list} />}
          <button type="button" className="board__info" aria-haspopup="dialog" aria-label={RECOMMENDATIONS}>
            <InfoIcon />
          </button>
        </div>
      </div>
      <section aria-label={`${board.title}: Board content`} className={phone || list ? undefined : 'board__split'}>
        {list ? (
          <BoardList items={cards} />
        ) : (
          <BoardGrid items={cards} path={board.path} selectedKey={selected?.key ?? null} phone={phone} />
        )}
        {shown && <Selected item={shown} gallery={gallery} />}
      </section>
      {phone && <BoardFiltersPhone brands={brandsOf(board)} />}
      <BoardActions items={cards} selected={shown?.key ?? null} />
    </main>
  );
}
