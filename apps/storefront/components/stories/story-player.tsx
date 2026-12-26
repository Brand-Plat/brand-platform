'use client';

import '@/styles/story-player.css';
import { type CSSProperties, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import BrandLogo from '@/components/icons/brand-logo';
import { Icon } from '@/components/icons/icon';
import RoundButton from '@/components/ui/round-button';
import { SponsoredDialog } from '@/components/ui/sponsored-info';
import { attachStream } from '@/lib/client/hls';
import type { StoryData, StorySlide, StorySponsors } from '@/lib/data/types';
import { useModal } from '@/lib/hooks/use-modal';
import { usePresence } from '@/lib/hooks/use-presence';
import StorySlideView from './story-slide';

export type RowStory = { id: string; entityId: string; cover: string };

const SLIDE_MS = 5000;
const FADE_MS = 225;
const HOLD_MS = 200;
const BESIDE = 440;
const NEXT_COVER = 210;
const LEAN = 5;
const TOP = 10;
const BLANK: StorySlide = { layout: 'empty' };

const placeOf = (steps: number, phone: boolean): CSSProperties => {
  if (steps === 0) return { translate: '0px', zIndex: TOP };
  if (phone) return { translate: `${Math.sign(steps) * 100}vw` };
  const away = Math.abs(steps);
  const x = Math.sign(steps) * (BESIDE + NEXT_COVER * (away - 1));
  return { translate: `${x}px ${18 * away * away}px`, rotate: `${steps * LEAN}deg`, zIndex: TOP - away };
};

function useStories(row: RowStory[], index: number) {
  const [stories, setStories] = useState<Record<string, StoryData | null>>({});
  const asked = useRef(new Set<string>());
  useEffect(() => {
    for (const story of row.slice(index, index + 2)) {
      if (asked.current.has(story.id)) continue;
      asked.current.add(story.id);
      fetch(`/api/stories?id=${story.id}`)
        .then((answer) => (answer.ok ? (answer.json() as Promise<StoryData>) : null))
        .catch(() => null)
        .then((data) => setStories((all) => ({ ...all, [story.id]: data })));
    }
  }, [row, index]);
  return stories;
}

function useStoryAddress(carousel: string, entityId: string, slideId: string | undefined) {
  useEffect(() => {
    const page = window.location.href;
    return () => window.history.replaceState(window.history.state, '', page);
  }, []);
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('cid', carousel);
    url.searchParams.set('sid', entityId);
    if (slideId) url.searchParams.set('slid', `ern:collection:cfl:${slideId}`);
    else url.searchParams.delete('slid');
    window.history.replaceState(window.history.state, '', url.toString().replaceAll('%3A', ':'));
  }, [carousel, entityId, slideId]);
}

function useSlideClock({
  slide,
  film,
  bar,
  paused,
  muted,
  onMuted,
  onEnd,
}: {
  slide: StorySlide | undefined;
  film: RefObject<HTMLVideoElement | null>;
  bar: RefObject<HTMLElement | null>;
  paused: boolean;
  muted: boolean;
  onMuted: () => void;
  onEnd: () => void;
}) {
  const played = useRef(0);
  const stream = slide && 'video' in slide ? slide.video?.stream : undefined;

  useEffect(() => {
    played.current = 0;
    const video = film.current;
    if (!video || !stream) return;
    const detach = attachStream(video, stream);
    return () => {
      video.pause();
      detach();
    };
  }, [slide, stream, film]);

  useEffect(() => {
    const video = stream ? film.current : null;
    if (!video) return;
    video.muted = muted;
    if (paused) video.pause();
    else
      video.play().catch(() => {
        video.muted = true;
        onMuted();
        video.play().catch(() => {});
      });
  }, [stream, slide, paused, muted, film, onMuted]);

  useEffect(() => {
    if (!slide) return;
    const video = stream ? film.current : null;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (!paused) played.current += Math.max(0, Math.min(now - last, 100));
      last = now;
      const share = video ? video.currentTime / (video.duration || SLIDE_MS / 1000) : played.current / SLIDE_MS;
      bar.current?.style.setProperty('scale', `${Math.min(1, share)} 1`);
      if (share >= 1 || video?.ended) return onEnd();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [slide, stream, paused, film, bar, onEnd]);

  return useCallback(() => {
    played.current = 0;
    if (film.current) film.current.currentTime = 0;
  }, [film]);
}

function TapHalf({
  label,
  phone,
  onTap,
  onHold,
}: {
  label: 'Previous' | 'Next';
  phone: boolean;
  onTap: () => void;
  onHold: (holding: boolean) => void;
}) {
  const timer = useRef(0);
  const held = useRef(false);
  const letGo = () => {
    window.clearTimeout(timer.current);
    if (held.current) onHold(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={`story-player__half story-player__half--${label.toLowerCase()}`}
      aria-label={label}
      {...(!phone && { tabIndex: -1, 'aria-hidden': true })}
      onPointerDown={() => {
        held.current = false;
        timer.current = window.setTimeout(() => {
          held.current = true;
          onHold(true);
        }, HOLD_MS);
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onClick={() => {
        if (!held.current) onTap();
        held.current = false;
      }}
    />
  );
}

export default function StoryPlayer({
  row,
  start,
  carousel,
  phone,
  onClose,
  sponsors,
}: {
  row: RowStory[];
  start: number;
  carousel: string;
  phone: boolean;
  onClose: () => void;
  sponsors: StorySponsors;
}) {
  const [at, setAt] = useState({ story: start, slide: 0 });
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(!phone);
  const [open, setOpen] = useState(true);
  const [sponsor, setSponsor] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const sponsorButton = useRef<HTMLButtonElement>(null);
  const { shown } = usePresence(open, FADE_MS);

  const story = row[at.story]!;
  const stories = useStories(row, at.story);
  const data = stories[story.id];
  const slides = data?.slides ?? [];
  const slide = data === undefined ? undefined : (slides[at.slide] ?? BLANK);
  const count = Math.max(slides.length, 1);
  const paused = !playing || sponsor !== null || !open;

  const close = useCallback(() => setOpen(false), []);
  useModal(panel, open, close);
  useEffect(() => {
    if (open) return;
    const gone = window.setTimeout(onClose, FADE_MS);
    return () => window.clearTimeout(gone);
  }, [open, onClose]);
  useStoryAddress(carousel, story.entityId, slide?.id);

  const goToStory = useCallback(
    (to: number) => {
      if (to >= row.length) return close();
      setAt({ story: to, slide: 0 });
      setPlaying(true);
    },
    [row.length, close],
  );
  const next = useCallback(() => {
    if (at.slide < count - 1) setAt({ ...at, slide: at.slide + 1 });
    else goToStory(at.story + 1);
  }, [at, count, goToStory]);
  const mute = useCallback(() => setMuted(true), []);
  const restart = useSlideClock({ slide, film, bar, paused, muted, onMuted: mute, onEnd: next });
  const previous = useCallback(() => {
    if (at.slide > 0) setAt({ ...at, slide: at.slide - 1 });
    else if (at.story > 0) goToStory(at.story - 1);
    else restart();
  }, [at, goToStory, restart]);

  useEffect(() => {
    if (sponsor !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') previous();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [next, previous, sponsor]);

  const showSponsor = (button: HTMLButtonElement) => {
    sponsorButton.current = button;
    setSponsor(sponsors[story.entityId] ?? '');
  };

  const player = (
    <div className="story-player__open">
      {!phone && at.story > 0 && (
        <button type="button" className="story-player__jump skip-over" onClick={() => goToStory(at.story - 1)}>
          Previous Story
        </button>
      )}
      {!phone && <RoundButton icon="chevronLeft" label="Previous" solid onClick={previous} />}
      <div className="story-player__device">
        <div className="story-player__stage" data-paused={paused || undefined}>
          <div className="story-player__slides">
            {data === undefined && (
              <div className="story-slide">
                <span
                  className="story-slide__media story-player__waiting"
                  style={{ backgroundImage: `url("${story.cover}")` }}
                />
                <Icon name="spinner" size="l" className="icon--turning story-player__loading" />
              </div>
            )}
            {(slides.length ? slides : [BLANK]).map(
              (each, i) =>
                (i === at.slide || i === at.slide + 1) && (
                  <StorySlideView
                    key={i}
                    slide={each}
                    cover={story.cover}
                    hidden={i !== at.slide}
                    onSponsor={showSponsor}
                    {...(i === at.slide && { film })}
                  />
                ),
            )}
            <TapHalf label="Previous" phone={phone} onTap={previous} onHold={(holding) => setPlaying(!holding)} />
            <TapHalf label="Next" phone={phone} onTap={next} onHold={(holding) => setPlaying(!holding)} />
          </div>
          <div
            className="story-player__bars"
            role="progressbar"
            aria-label={`Slide ${at.slide + 1} from ${count}`}
            aria-valuemin={1}
            aria-valuemax={count}
            aria-valuenow={at.slide + 1}
          >
            {slides.map((_, i) => (
              <span key={i}>
                <span
                  key={i === at.slide ? 'filling' : 'still'}
                  ref={i === at.slide ? bar : undefined}
                  className={i < at.slide ? 'is-full' : undefined}
                />
              </span>
            ))}
          </div>
          <div className="story-player__controls" role="group" aria-label={data?.title ?? ''}>
            <RoundButton
              icon={paused ? 'play' : 'pause'}
              label={`${paused ? 'play' : 'pause'}: ${data?.title ?? ''}`}
              onClick={() => setPlaying(!playing)}
            />
            <RoundButton
              icon={muted ? 'mute' : 'volume'}
              label={muted ? 'Unmute' : 'mute'}
              onClick={() => setMuted(!muted)}
            />
          </div>
        </div>
        {!phone && <img className="story-player__frame" src="/story-phone.webp" alt="" draggable={false} />}
      </div>
      {!phone && <RoundButton icon="chevronRight" label="Next" solid onClick={next} />}
      {!phone && at.story < row.length - 1 && (
        <button type="button" className="story-player__jump skip-over" onClick={() => goToStory(at.story + 1)}>
          Next Story
        </button>
      )}
    </div>
  );

  return createPortal(
    <>
      <div
        ref={panel}
        tabIndex={-1}
        className={`story-player${phone ? ' story-player--phone' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={data?.title || 'Story'}
        data-shown={shown || undefined}
      >
        <div className="story-player__light" aria-hidden="true">
          {[at.story - 1, at.story, at.story + 1].map(
            (i) =>
              row[i] && (
                <span
                  key={row[i].id}
                  data-on={i === at.story || undefined}
                  style={{ backgroundImage: `url("${row[i].cover}")` }}
                />
              ),
          )}
        </div>
        {!phone && <BrandLogo titleId="story-logo" />}
        {row.map((each, i) => (
          <div
            key={each.id}
            className="story-player__story"
            data-open={i === at.story || undefined}
            style={placeOf(i - at.story, phone)}
          >
            {i === at.story ? (
              player
            ) : (
              <button
                type="button"
                className="story-player__cover"
                tabIndex={-1}
                aria-hidden="true"
                style={{ backgroundImage: `url("${each.cover}")` }}
                onClick={() => goToStory(i)}
              />
            )}
          </div>
        ))}
        <RoundButton icon="close" label="Close" className="story-player__close" onClick={close} />
      </div>
      <SponsoredDialog
        open={sponsor !== null}
        onClose={() => setSponsor(null)}
        trigger={sponsorButton}
        sponsor={sponsor || undefined}
      />
    </>,
    document.body,
  );
}
