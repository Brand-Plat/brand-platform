'use client';

import { type RefObject, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import { attachStream } from '@/lib/client/hls';

const UPRIGHT = '(max-width: 1023px)';

const isStream = (src: string) => /\.m3u8(?:$|\?)/.test(src);

function useUpright() {
  const [upright, setUpright] = useState(false);
  useEffect(() => {
    const screen = matchMedia(UPRIGHT);
    const look = () => setUpright(screen.matches);
    look();
    screen.addEventListener('change', look);
    return () => screen.removeEventListener('change', look);
  }, []);

  return upright;
}

function useSeen(video: RefObject<HTMLVideoElement | null>) {
  const [near, setNear] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = video.current!;
    const coming = new IntersectionObserver(([seen]) => seen?.isIntersecting && setNear(true), {
      rootMargin: '50% 0px',
    });
    const here = new IntersectionObserver(([seen]) => setOnScreen(!!seen?.isIntersecting), { threshold: 0.25 });
    coming.observe(el);
    here.observe(el);
    return () => {
      coming.disconnect();
      here.disconnect();
    };
  }, [video]);

  return { near, onScreen };
}

export default function BannerVideo({
  src,
  poster,
  mobileSrc,
  mobilePoster,
}: {
  src: string;
  poster: string;
  mobileSrc?: string | undefined;
  mobilePoster?: string | undefined;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stopped = useRef(false);
  const [playing, setPlaying] = useState(false);
  const upright = useUpright();
  const { near, onScreen } = useSeen(video);
  const cut = upright && mobileSrc ? { src: mobileSrc, poster: mobilePoster ?? poster } : { src, poster };

  useEffect(() => {
    if (near && isStream(cut.src)) return attachStream(video.current!, cut.src);
    return;
  }, [near, cut.src]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: turning the phone changes the film, which then starts again.
  useEffect(() => {
    const el = video.current!;
    if (!near || !onScreen || stopped.current) return;
    el.currentTime = 0;
    const play = () => void el.play().catch(() => {});
    play();
    el.addEventListener('loadeddata', play);
    return () => {
      el.removeEventListener('loadeddata', play);
      el.pause();
    };
  }, [near, onScreen, cut.src]);

  const toggle = () => {
    const el = video.current!;
    stopped.current = !el.paused;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
  };

  return (
    <div className="banner__video">
      <video
        ref={video}
        src={near && !isStream(cut.src) ? cut.src : undefined}
        poster={cut.poster}
        muted
        loop
        playsInline
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button
        type="button"
        className="banner__play"
        data-paused={!playing || undefined}
        aria-label={playing ? 'pause' : 'play'}
        onClick={toggle}
      >
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
    </div>
  );
}
