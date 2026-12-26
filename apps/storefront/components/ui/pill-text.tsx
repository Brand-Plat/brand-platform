/** A pill button's words: under the pointer they roll down and the same words follow them in from above (.pill__roll, design-system.css). */
export default function PillText({ children, className = '' }: { children: string; className?: string }) {
  return (
    <span className={`pill__text ${className}`}>
      <span className="pill__roll">{children}</span>
    </span>
  );
}
