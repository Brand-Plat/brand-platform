'use client';

import { keyed } from '@/lib/utils/keyed';
import '@/styles/look-gallery.css';
import { type PointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/icons/icon';
import type { LookMedium } from '@/components/look/types';
import CardHeart from '@/components/ui/card-heart';
import RoundButton from '@/components/ui/round-button';
import { attachStream } from '@/lib/client/hls';
import { useModal } from '@/lib/hooks/use-modal';

const pictureOf = (medium: LookMedium) =>
  medium.type === 'image' ? medium.image : (medium.stream ?? medium.poster ?? 'video');

const ZOOM_WIDTH = 2000;

type Picture = Extract<LookMedium, { type: 'image' }>;

export default function LookGallery({
  media,
  creatorName,
  withWishlist,
}: {
  media: LookMedium[];
  creatorName: string;
  withWishlist: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [reached, setReached] = useState(0);
  const [viewing, setViewing] = useState(false);
  const list = useRef<HTMLUListElement>(null);

  const show = useCallback((i: number) => {
    setIndex(i);
    setReached((most) => Math.max(most, i));
  }, []);
  const go = (i: number) => {
    show(i);
    list.current?.scrollTo({ left: i * list.current.clientWidth, behavior: 'smooth' });
  };
  const closeViewer = useCallback(() => setViewing(false), []);

  return (
    <div className="look-gallery" data-testid="outfit-view-gallery">
      {(media.length > 1 || media[0]?.type === 'image') && (
        <Thumbnails media={media} active={index} onSelect={go} arrows />
      )}
      <div className="look-gallery__main">
        {withWishlist && <CardHeart />}
        <ul
          ref={list}
          role="list"
          onScroll={(e) => {
            const { scrollLeft, clientWidth } = e.currentTarget;
            const i = Math.round(scrollLeft / Math.max(1, clientWidth));
            if (i !== index && media[i]) show(i);
          }}
        >
          {keyed(media, pictureOf).map(({ key, item: medium }, i) => (
            <li key={key}>
              {medium.type === 'image' ? (
                <MagnifiedPicture
                  picture={i <= reached + 1 ? medium : null}
                  onOpen={() => {
                    show(i);
                    setViewing(true);
                  }}
                />
              ) : (
                <Video medium={medium} />
              )}
            </li>
          ))}
        </ul>
      </div>
      {viewing && <Viewer media={media} start={index} creatorName={creatorName} onClose={closeViewer} />}
    </div>
  );
}

function Thumbnail({ medium }: { medium: LookMedium }) {
  if (medium.type === 'image') return <img draggable={false} alt={medium.alt} src={medium.thumb} />;
  const { poster } = medium;
  const src = poster && /^https?:/.test(poster) ? `${poster.split('?')[0]}?imwidth=160` : poster;
  return (
    <>
      {src && <img draggable={false} alt="" src={src} />}
      <Icon name="playCircle" title="Video" />
    </>
  );
}

function Thumbnails({
  media,
  active,
  onSelect,
  arrows = false,
}: {
  media: LookMedium[];
  active: number;
  onSelect: (i: number) => void;
  arrows?: boolean;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState({ above: false, below: false });
  useEffect(() => {
    const el = list.current;
    if (!el || !arrows) return;
    const look = () =>
      setMore({ above: el.scrollTop > 0, below: el.scrollTop + el.clientHeight < el.scrollHeight - 1 });
    const sizes = new ResizeObserver(look);
    sizes.observe(el);
    el.addEventListener('scroll', look, { passive: true });
    return () => {
      sizes.disconnect();
      el.removeEventListener('scroll', look);
    };
  }, [arrows]);
  const page = (direction: 1 | -1) =>
    list.current?.scrollBy({ top: direction * list.current.clientHeight, behavior: 'smooth' });

  return (
    <div className="thumbnails">
      <ul ref={list} role="list">
        {keyed(media, pictureOf).map(({ key, item: medium }, i) => (
          <li key={key}>
            <button
              type="button"
              aria-current={i === active || undefined}
              onClick={() => onSelect(i)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && onSelect(i)}
            >
              <Thumbnail medium={medium} />
            </button>
          </li>
        ))}
      </ul>
      {more.above && (
        <RoundButton
          icon="chevronUp"
          label="Pictures above"
          solid
          tabIndex={-1}
          className="thumbnails__up"
          onClick={() => page(-1)}
        />
      )}
      {more.below && (
        <RoundButton
          icon="chevronDown"
          label="Pictures below"
          solid
          tabIndex={-1}
          className="thumbnails__down"
          onClick={() => page(1)}
        />
      )}
    </div>
  );
}

function MagnifiedPicture({ picture, onOpen }: { picture: Picture | null; onOpen: () => void }) {
  const [zoom, setZoom] = useState<{ scale: number; transformOrigin: string } | null>(null);
  const follow = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    setZoom({
      scale: ZOOM_WIDTH / box.width,
      transformOrigin: `${e.clientX - box.left}px ${e.clientY - box.top}px`,
    });
  };
  return (
    <button
      type="button"
      className="look-gallery__picture"
      onClick={onOpen}
      onPointerMove={follow}
      onPointerLeave={() => setZoom(null)}
    >
      {picture && <img draggable={false} alt={picture.alt} src={picture.image} style={zoom ?? undefined} />}
    </button>
  );
}

function Video({ medium }: { medium: Extract<LookMedium, { type: 'video' }> }) {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    const el = video.current;
    if (!el || !medium.stream) return;
    el.muted = true;
    const detach = attachStream(el, medium.stream);
    let inView = false;
    const play = () => {
      if (inView && document.visibilityState === 'visible') el.play().catch(() => {});
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry!.isIntersecting;
        if (inView) play();
        else el.pause();
      },
      { threshold: 0.5 },
    );
    observer.observe(el);
    document.addEventListener('visibilitychange', play);
    el.addEventListener('canplay', play);
    return () => {
      document.removeEventListener('visibilitychange', play);
      el.removeEventListener('canplay', play);
      observer.disconnect();
      detach();
    };
  }, [medium.stream]);
  return (
    <div className="look-gallery__video">
      <video
        ref={video}
        controls={started}
        controlsList="nodownload"
        playsInline
        muted
        poster={medium.poster ?? undefined}
        onPlaying={() => setStarted(true)}
      />
      {!started && (
        <button type="button" aria-label="Play" onClick={() => video.current?.play().catch(() => {})}>
          <Icon name="play" />
        </button>
      )}
    </div>
  );
}

/**
 * The pictures across the whole screen. A click magnifies the one shown around
 * the point clicked, and another puts it back.
 */
export function Viewer({
  media,
  start,
  creatorName,
  onClose,
}: {
  media: LookMedium[];
  start: number;
  creatorName: string;
  onClose: () => void;
}) {
  const [current, setCurrent] = useState(start);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  useModal(panel, true, onClose);
  const medium = media[current]!;
  const show = (i: number) => {
    setCurrent((i + media.length) % media.length);
    setZoom(null);
  };

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    el.scrollTo({
      left: zoom ? zoom.x * el.scrollWidth - el.clientWidth / 2 : 0,
      top: zoom ? zoom.y * el.scrollHeight - el.clientHeight / 2 : 0,
      behavior: 'instant',
    });
  }, [zoom]);

  return createPortal(
    <div ref={panel} tabIndex={-1} className="viewer" role="dialog" aria-modal="true" aria-label={creatorName}>
      <Thumbnails media={media} active={current} onSelect={show} />
      <div ref={stage} className="viewer__stage" data-zoomed={zoom ? '' : undefined}>
        {medium.type === 'image' ? (
          <button
            key={current}
            type="button"
            aria-pressed={!!zoom}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const at = e.detail
                ? { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height }
                : { x: 0.5, y: 0.5 };
              setZoom(zoom ? null : at);
            }}
          >
            <img draggable={false} alt={medium.alt} src={medium.image} />
          </button>
        ) : (
          <Video key={current} medium={medium} />
        )}
      </div>
      <div className="viewer__bar">
        <span>
          {current + 1} of {media.length}
        </span>
        <RoundButton icon="chevronLeft" label="previous image" onClick={() => show(current - 1)} />
        <RoundButton icon="chevronRight" label="next image" onClick={() => show(current + 1)} />
        <RoundButton icon="close" label="Close" onClick={onClose} />
      </div>
    </div>,
    document.body,
  );
}
