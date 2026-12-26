'use client';

import { useEffect, useRef } from 'react';
import { popConfetti } from '@/lib/scenes/confetti/create';

const COLORS = ['#cdfc56', '#ffffff', '#95cdf2', '#cdfc56', '#131313', '#ffffff'];

/** One pop of confetti over the box it is in, when it appears. It plays for everyone: it is short, small and the answer to the visitor's own order. */
export default function Confetti() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const pop = popConfetti(canvas.current!, { colors: COLORS, delay: 350 });
    return () => pop.dispose();
  }, []);
  // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a drawing; nothing in it takes the focus.
  return <canvas ref={canvas} className="confetti" aria-hidden="true" />;
}
