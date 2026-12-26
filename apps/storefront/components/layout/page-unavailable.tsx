import '@/styles/error-page.css';
import SorryIcons from './sorry-icons';

/** What a creator or outfit that isn't here any more shows, sent with a 404. */
export default function PageUnavailable() {
  return (
    <main id="main-content" className="sorry" tabIndex={-1}>
      <SorryIcons />
      <h1>This page is no longer available</h1>
    </main>
  );
}
