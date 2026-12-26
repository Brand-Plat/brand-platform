'use client';

import { type RefObject, useEffect, useRef, useState } from 'react';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import { Icon } from '@/components/icons/icon';
import PillText from '@/components/ui/pill-text';
import { attachStream } from '@/lib/client/hls';

function useStreamWhenNear(ref: RefObject<HTMLVideoElement | null>, stream: string) {
  const [near, setNear] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (entry!.isIntersecting) setNear(true);
        else video.pause();
      },
      { rootMargin: '300px' },
    );
    watch.observe(video);
    return () => watch.disconnect();
  }, [ref]);

  useEffect(() => {
    const video = ref.current;
    if (!video || !near) return;
    video.muted = true;
    const onLoaded = () => setLoaded(true);
    video.addEventListener('loadeddata', onLoaded);
    const detach = attachStream(video, stream);
    return () => {
      video.removeEventListener('loadeddata', onLoaded);
      setLoaded(false);
      detach();
    };
  }, [ref, stream, near]);

  return loaded;
}

export default function CreatorVideo({
  id,
  stream,
  label,
  href,
  shop,
}: {
  id: string;
  stream: string;
  label: string;
  href: string | null;
  shop: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const loaded = useStreamWhenNear(ref, stream);
  const [playing, setPlaying] = useState(false);
  const kept = useRef(false);

  const play = () => ref.current?.play().catch(() => {});
  const video = (
    <video
      ref={ref}
      aria-label={label}
      data-testid="video-content-card"
      data-loaded={loaded || undefined}
      controlsList="nodownload"
      preload="metadata"
      playsInline
      muted
      loop
      onPlay={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
    />
  );
  return (
    <article
      className="post-video bitten"
      data-post={id}
      onPointerEnter={(e) => e.pointerType === 'mouse' && play()}
      onPointerLeave={(e) => e.pointerType === 'mouse' && !kept.current && ref.current?.pause()}
    >
      {href ? (
        <a href={href} aria-label={shop ? `Shop this look: ${label}` : label}>
          {video}
        </a>
      ) : (
        video
      )}
      <div className="bite bite--top">
        <button
          type="button"
          className="round"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={() => {
            kept.current = !kept.current;
            if (kept.current) play();
            else ref.current?.pause();
          }}
        >
          {playing ? <span className="post-video__pause" aria-hidden="true" /> : <Icon name="play" />}
        </button>
      </div>
      {shop && href && (
        <div className="bite">
          <a className="pill pill--small" href={href}>
            <PillText>Shop this look</PillText>
            <span className="pill__arrow">
              <ArrowRightIcon />
            </span>
          </a>
        </div>
      )}
    </article>
  );
}
