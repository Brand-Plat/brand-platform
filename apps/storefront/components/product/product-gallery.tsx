'use client';

import { type KeyboardEvent, type PointerEvent, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import { Viewer } from '@/components/look/look-gallery';
import { useColourPreview } from '@/components/product/colour-preview';
import type { ProductMedium } from '@/components/product/types';
import CardHeart from '@/components/ui/card-heart';
import Flags from '@/components/ui/flags';
import RoundButton from '@/components/ui/round-button';
import { attachStream } from '@/lib/client/hls';

type Photo = Extract<ProductMedium, { type: 'image' }>;
type Video = Extract<ProductMedium, { type: 'video' }>;

function useMoreToScroll(list: RefObject<HTMLElement | null>) {
  const [more, setMore] = useState({ above: false, below: false });

  useEffect(() => {
    const el = list.current!;
    const look = () =>
      setMore({ above: el.scrollTop > 1, below: el.scrollHeight - el.clientHeight - el.scrollTop > 1 });
    const size = new ResizeObserver(look);
    size.observe(el);
    el.addEventListener('scroll', look, { passive: true });
    return () => {
      size.disconnect();
      el.removeEventListener('scroll', look);
    };
  }, [list]);

  return more;
}

function Thumbnail({
  medium,
  name,
  i,
  active,
  onShow,
}: {
  medium: ProductMedium;
  name: string;
  i: number;
  active: boolean;
  onShow: (i: number) => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={`gallery-tab-${i}`}
      aria-controls="gallery-stage"
      aria-selected={active}
      aria-label={name}
      tabIndex={active ? 0 : -1}
      className="gallery__thumb"
      onPointerEnter={(e) => e.pointerType === 'mouse' && onShow(i)}
      onClick={() => onShow(i)}
    >
      <img draggable={false} alt="" src={medium.thumb} loading={i < 6 ? undefined : 'lazy'} />
      {medium.type === 'video' && (
        <span className="gallery__play">
          <Icon name="play" />
        </span>
      )}
    </button>
  );
}

// biome-ignore lint/style/useNamingConvention: the browser names the keys (KeyboardEvent.key).
const WAY: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

function Thumbnails({
  media,
  active,
  onShow,
}: {
  media: ProductMedium[];
  active: number;
  onShow: (i: number) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const more = useMoreToScroll(list);

  const move = (way: 1 | -1) => list.current?.scrollBy({ top: way * list.current.clientHeight });
  const onKeyDown = (e: KeyboardEvent) => {
    const way = WAY[e.key];
    if (!way) return;
    e.preventDefault();
    const next = (active + way + media.length) % media.length;
    onShow(next);
    (list.current?.children[next] as HTMLElement | undefined)?.focus();
  };

  return (
    <div className="gallery__side">
      <div
        ref={list}
        className="gallery__thumbs"
        role="tablist"
        aria-label="Pictures of this product"
        aria-orientation="vertical"
        onKeyDown={onKeyDown}
      >
        {media.map((medium, i) => (
          <Thumbnail
            key={medium.thumb}
            medium={medium}
            name={`${medium.type === 'video' ? 'Video' : 'Picture'} ${i + 1} of ${media.length}`}
            i={i}
            active={i === active}
            onShow={onShow}
          />
        ))}
      </div>
      {more.above && (
        <RoundButton
          icon="chevronUp"
          label="Scroll up"
          solid
          tabIndex={-1}
          className="gallery__scroll gallery__scroll--up"
          onClick={() => move(-1)}
        />
      )}
      {more.below && (
        <RoundButton
          icon="chevronDown"
          label="Scroll down"
          solid
          tabIndex={-1}
          className="gallery__scroll"
          onClick={() => move(1)}
        />
      )}
    </div>
  );
}

function LargePhoto({ photo, first, onOpen }: { photo: Photo; first: boolean; onOpen: () => void }) {
  const [origin, setOrigin] = useState('50% 50%');
  const follow = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const part = (at: number, size: number) => `${(at / size) * 100}%`;
    setOrigin(`${part(e.clientX - box.left, box.width)} ${part(e.clientY - box.top, box.height)}`);
  };
  return (
    <button type="button" className="gallery__large" aria-haspopup="dialog" onClick={onOpen} onPointerMove={follow}>
      <img
        draggable={false}
        alt={photo.alt}
        src={photo.image}
        fetchPriority={first ? 'high' : 'auto'}
        style={{ transformOrigin: origin }}
      />
    </button>
  );
}

function LargeVideo({ video }: { video: Video }) {
  const player = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const play = useCallback(() => void player.current?.play().catch(() => {}), []);

  useEffect(() => {
    const el = player.current!;
    const detach = attachStream(el, video.stream);
    const resume = () => {
      if (!document.hidden) play();
    };
    el.addEventListener('loadeddata', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      el.removeEventListener('loadeddata', resume);
      document.removeEventListener('visibilitychange', resume);
      detach();
    };
  }, [video.stream, play]);

  return (
    <div className="gallery__large">
      <video
        ref={player}
        poster={video.poster}
        controls={started}
        controlsList="nodownload"
        muted
        loop
        playsInline
        onPlaying={() => setStarted(true)}
      />
      {!started && (
        <button type="button" className="gallery__cover" aria-label="Play" onClick={play}>
          <span className="gallery__play">
            <Icon name="play" />
          </span>
        </button>
      )}
    </div>
  );
}

/** A product's pictures. While the pointer is on another colour, that colour's picture stands in for them. */
export default function ProductGallery({
  media,
  flags,
  usp,
  title,
}: {
  media: ProductMedium[];
  flags: { kind: string; label: string }[];
  usp?: string | undefined;
  title: string;
}) {
  const [active, setActive] = useState(0);
  const [viewing, setViewing] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const preview = useColourPreview();
  const shown = media[active];

  const open = () => {
    opener.current = document.activeElement as HTMLElement | null;
    setViewing(true);
  };
  const close = useCallback(() => {
    setViewing(false);
    opener.current?.focus();
  }, []);

  return (
    <section className="gallery" aria-label="Product pictures">
      <Thumbnails media={media} active={active} onShow={setActive} />
      <div className="gallery__main">
        {usp && <p className="gallery__usp">{usp}</p>}
        <div id="gallery-stage" className="gallery__stage" role="tabpanel" aria-labelledby={`gallery-tab-${active}`}>
          {shown?.type === 'image' && <LargePhoto photo={shown} first={active === 0} onOpen={open} />}
          {shown?.type === 'video' && <LargeVideo key={shown.stream} video={shown} />}
          {preview && <img className="gallery__preview" alt="" src={preview.image} />}
          <Flags flags={flags} className="gallery__flags" />
          <CardHeart className="card-heart gallery__heart" />
        </div>
      </div>
      {viewing && (
        <Viewer
          media={media.map((m) => (m.type === 'image' ? m : { type: 'video', stream: m.stream, poster: m.poster }))}
          start={active}
          creatorName={title}
          onClose={close}
        />
      )}
    </section>
  );
}
