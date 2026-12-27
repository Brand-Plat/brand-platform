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
import StorySlideView from './story-slide-view';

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

  // biome-ignore lint/correctness/useExhaustiveDependencies: every slide starts its own clock, also with the same film.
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: every slide plays from its start, also with the same film.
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

type Props = {
  row: RowStory[];
  start: number;
  carousel: string;
  phone: boolean;
  onClose: () => void;
  sponsors: StorySponsors;
};
type Place = { story: number; slide: number };
type Playing = ReturnType<typeof useStoryPlayer>;

function useStoryAt(row: RowStory[], at: Place) {
  const story = row[at.story]!;
  const stories = useStories(row, at.story);
  const data = stories[story.id];
  const slides = data?.slides ?? [];
  const slide = data === undefined ? undefined : (slides[at.slide] ?? BLANK);
  return { story, data, slides, slide, count: Math.max(slides.length, 1) };
}

function useFadeOut(onClose: () => void, panel: RefObject<HTMLDivElement | null>) {
  const [open, setOpen] = useState(true);
  const { shown } = usePresence(open, FADE_MS);
  const close = useCallback(() => setOpen(false), []);
  useModal(panel, open, close);
  useEffect(() => {
    if (open) return;
    const gone = window.setTimeout(onClose, FADE_MS);
    return () => window.clearTimeout(gone);
  }, [open, onClose]);
  return { open, shown, close };
}

function useArrowKeys(active: boolean, next: () => void, previous: () => void) {
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') previous();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [next, previous, active]);
}

function useStoryPlayer({ row, start, carousel, phone, onClose }: Omit<Props, 'sponsors'>, stopped: boolean) {
  const [at, setAt] = useState<Place>({ story: start, slide: 0 });
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(!phone);
  const panel = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const shownStory = useStoryAt(row, at);
  const { story, slide, count } = shownStory;
  const { open, shown, close } = useFadeOut(onClose, panel);
  const paused = !playing || stopped || !open;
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
  useArrowKeys(!stopped, next, previous);

  return {
    ...shownStory,
    at,
    panel,
    film,
    bar,
    shown,
    paused,
    muted,
    close,
    goToStory,
    next,
    previous,
    hold: (holding: boolean) => setPlaying(!holding),
    togglePlaying: () => setPlaying(!playing),
    toggleMuted: () => setMuted(!muted),
  };
}

function Waiting({ cover }: { cover: string }) {
  return (
    <div className="story-slide">
      <span className="story-slide__media story-player__waiting" style={{ backgroundImage: `url("${cover}")` }} />
      <Icon name="spinner" size="l" className="icon--turning story-player__loading" />
    </div>
  );
}

type OnSponsor = (button: HTMLButtonElement) => void;

function Slides({ player, phone, onSponsor }: { player: Playing; phone: boolean; onSponsor: OnSponsor }) {
  const { at, story, data, slides, film, previous, next, hold } = player;
  return (
    <div className="story-player__slides">
      {data === undefined && <Waiting cover={story.cover} />}
      {(slides.length ? slides : [BLANK]).map(
        (each, i) =>
          (i === at.slide || i === at.slide + 1) && (
            <StorySlideView
              key={i}
              slide={each}
              cover={story.cover}
              hidden={i !== at.slide}
              onSponsor={onSponsor}
              {...(i === at.slide && { film })}
            />
          ),
      )}
      <TapHalf label="Previous" phone={phone} onTap={previous} onHold={hold} />
      <TapHalf label="Next" phone={phone} onTap={next} onHold={hold} />
    </div>
  );
}

function Bars({ player: { at, slides, count, bar } }: { player: Playing }) {
  return (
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
  );
}

function Controls({ player: { data, paused, muted, togglePlaying, toggleMuted } }: { player: Playing }) {
  const title = data?.title ?? '';
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields, and never gets narrower than its content.
    <div className="story-player__controls" role="group" aria-label={title}>
      <RoundButton
        icon={paused ? 'play' : 'pause'}
        label={`${paused ? 'play' : 'pause'}: ${title}`}
        onClick={togglePlaying}
      />
      <RoundButton icon={muted ? 'mute' : 'volume'} label={muted ? 'Unmute' : 'mute'} onClick={toggleMuted} />
    </div>
  );
}

function JumpButton({ to, onJump, children }: { to: number; onJump: (story: number) => void; children: string }) {
  return (
    <button type="button" className="story-player__jump skip-over" onClick={() => onJump(to)}>
      {children}
    </button>
  );
}

type OpenStoryProps = { player: Playing; last: number; phone: boolean; onSponsor: OnSponsor };

function OpenStory({ player, last, phone, onSponsor }: OpenStoryProps) {
  const { at, paused, previous, next, goToStory } = player;
  return (
    <div className="story-player__open">
      {!phone && at.story > 0 && (
        <JumpButton to={at.story - 1} onJump={goToStory}>
          Previous Story
        </JumpButton>
      )}
      {!phone && <RoundButton icon="chevronLeft" label="Previous" solid onClick={previous} />}
      <div className="story-player__device">
        <div className="story-player__stage" data-paused={paused || undefined}>
          <Slides player={player} phone={phone} onSponsor={onSponsor} />
          <Bars player={player} />
          <Controls player={player} />
        </div>
        {!phone && <img className="story-player__frame" src="/story-phone.webp" alt="" draggable={false} />}
      </div>
      {!phone && <RoundButton icon="chevronRight" label="Next" solid onClick={next} />}
      {!phone && at.story < last && (
        <JumpButton to={at.story + 1} onJump={goToStory}>
          Next Story
        </JumpButton>
      )}
    </div>
  );
}

function Light({ row, story }: { row: RowStory[]; story: number }) {
  return (
    <div className="story-player__light" aria-hidden="true">
      {[story - 1, story, story + 1].map(
        (i) =>
          row[i] && (
            <span
              key={row[i].id}
              data-on={i === story || undefined}
              style={{ backgroundImage: `url("${row[i].cover}")` }}
            />
          ),
      )}
    </div>
  );
}

function CoverButton({ cover, onOpen }: { cover: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="story-player__cover"
      tabIndex={-1}
      aria-hidden="true"
      style={{ backgroundImage: `url("${cover}")` }}
      onClick={onOpen}
    />
  );
}

export default function StoryPlayer({ sponsors, ...props }: Props) {
  const { row, phone } = props;
  const [sponsor, setSponsor] = useState<string | null>(null);
  const sponsorButton = useRef<HTMLButtonElement>(null);
  const player = useStoryPlayer(props, sponsor !== null);
  const { at, story, data, panel, shown, close, goToStory } = player;

  const showSponsor = (button: HTMLButtonElement) => {
    sponsorButton.current = button;
    setSponsor(sponsors[story.entityId] ?? '');
  };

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
        <Light row={row} story={at.story} />
        {!phone && <BrandLogo titleId="story-logo" />}
        {row.map((each, i) => (
          <div
            key={each.id}
            className="story-player__story"
            data-open={i === at.story || undefined}
            style={placeOf(i - at.story, phone)}
          >
            {i === at.story ? (
              <OpenStory player={player} last={row.length - 1} phone={phone} onSponsor={showSponsor} />
            ) : (
              <CoverButton cover={each.cover} onOpen={() => goToStory(i)} />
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
