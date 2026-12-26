import type { CSSProperties } from 'react';
import type { CreatorFace } from './types';

/** A creator's cover photo, cropped around their face (styles/creators.css). */
export default function CreatorPhoto({
  src,
  face,
  className = '',
}: {
  src: string;
  face: CreatorFace;
  className?: string;
}) {
  return (
    <span
      className={`face ${className}`}
      style={{ '--x': face.x, '--y': face.y, '--zoom': face.zoom } as CSSProperties}
    >
      <img src={src} alt="" loading="lazy" draggable={false} />
    </span>
  );
}
