import type { Product } from '@/components/home/types';
import Was from '@/components/ui/was';

type Part = Product['price'][number];
const lookOf = (part: Part) => (part.sale ? 'price__sale' : part.strike ? 'price__was' : undefined);

/** A price as its parts: "From", what it costs now, and what it cost before. */
export default function Price({ parts, className = '' }: { parts: readonly Part[]; className?: string }) {
  return (
    <p className={`price ${className}`.trim()}>
      {parts.map((part) => (
        <span key={`${part.text}-${part.sale}-${part.strike}`} className={lookOf(part)}>
          {part.strike && <Was />}
          {part.text}
        </span>
      ))}
    </p>
  );
}
