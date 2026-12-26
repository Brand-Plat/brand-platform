const LINKS = [
  { id: 'main-content', text: 'Skip to main content' },
  { id: 'header-search-input', text: 'Skip to search' },
];
const ASSISTANT = { id: 'brand-assistant-entrypoint', text: 'Skip to Brand Assistant' };

/** For keyboards: the first thing Tab reaches, and seen only while it has focus (.skip-links, pieces.css). */
export default function SkipLinks({ assistant = true }: { assistant?: boolean }) {
  return (
    <nav className="skip-links" aria-label="Skip links">
      {[...LINKS, ...(assistant ? [ASSISTANT] : [])].map(({ id, text }) => (
        <a key={id} href={`#${id}`}>
          {text}
        </a>
      ))}
    </nav>
  );
}
