'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import { attachStream } from '@/lib/client/hls';

/**
 * A story's large video, with the browser's own controls. A page can have an
 * upright and a wide cut of the same video and hide one with CSS: only the one
 * that shows loads its stream, and it plays while it is on screen.
 */
export function ImmersiveVideo({ src, poster }: { src: string; poster: string }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current!;
    let detach: (() => void) | undefined;
    const size = new ResizeObserver(() => {
      const shows = el.offsetWidth > 0;
      if (shows) detach ??= attachStream(el, src);
      else {
        detach?.();
        detach = undefined;
      }
    });
    let onScreen = false;
    const play = () => {
      if (onScreen) el.play().catch(() => {});
    };
    const view = new IntersectionObserver(
      ([seen]) => {
        onScreen = !!seen?.isIntersecting;
        if (onScreen) play();
        else el.pause();
      },
      { threshold: 0.25 },
    );
    el.addEventListener('loadeddata', play);
    size.observe(el);
    view.observe(el);
    return () => {
      el.removeEventListener('loadeddata', play);
      size.disconnect();
      view.disconnect();
      detach?.();
    };
  }, [src]);
  return <video ref={video} poster={poster} controls controlsList="nodownload" muted loop playsInline preload="auto" />;
}

/** A highlight's short clip, with a play and pause button cut into its top corner. */
export function HighlightVideo({ src, poster }: { src: string; poster: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const play = useCallback(() => video.current?.play().catch(() => {}), []);
  useEffect(() => {
    void play();
  }, [play]);
  return (
    <>
      <video
        ref={video}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <div className="bite bite--top">
        <button
          type="button"
          className="round"
          aria-label={playing ? 'pause' : 'play'}
          onClick={() => (playing ? video.current?.pause() : play())}
        >
          {playing ? <span className="hero-slides__pause" aria-hidden="true" /> : <Icon name="play" />}
        </button>
      </div>
    </>
  );
}
