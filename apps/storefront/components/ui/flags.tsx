const LOOK: Record<string, string> = {
  DEAL: 'flag--sale',
  SALE: 'flag--sale',
  PREMIUM: 'flag--dark',
  PREMIUM_BEAUTY: 'flag--dark',
};

/** The small labels on a product's picture: "-20%", "New", "Designer". */
export default function Flags({
  flags,
  className = '',
}: {
  flags: { kind: string; label: string }[];
  className?: string;
}) {
  if (!flags.length) return null;
  return (
    <ul className={`flags ${className}`.trim()} role="list">
      {flags.map(({ kind, label }) => (
        <li key={`${kind}-${label}`} className={`flag ${LOOK[kind] ?? ''}`.trim()}>
          {label}
        </li>
      ))}
    </ul>
  );
}
