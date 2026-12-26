'use client';

import { useEffect, useRef } from 'react';
import { attachStream } from '@/lib/client/hls';
import type { ReleaseMedium } from '@/lib/data/types';

export default function ReleaseMedia({ item, eager = false }: { item: ReleaseMedium; eager?: boolean }) {
  return 'video' in item ? (
    <Video {...item} />
  ) : (
    <img src={item.src} alt={item.alt} loading={eager ? undefined : 'lazy'} />
  );
}

function Video({ video: stream, poster }: { video: string; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let detach: (() => void) | null = null;
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return video.pause();
        video.muted = true;
        detach ??= attachStream(video, stream);
        video.play().catch(() => {});
      },
      { rootMargin: '200px 0px' },
    );
    near.observe(video);
    return () => {
      near.disconnect();
      video.pause();
      detach?.();
    };
  }, [stream]);
  return <video ref={ref} poster={poster} controls controlsList="nodownload" preload="none" playsInline loop muted />;
}
