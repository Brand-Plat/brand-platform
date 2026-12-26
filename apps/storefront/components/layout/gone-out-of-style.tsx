import Link from 'next/link';
import type { ReactNode } from 'react';
import '@/styles/error-page.css';
import SorryIcons from './sorry-icons';

/**
 * What an address that leads nowhere shows, sent with a 404. The error page
 * uses it too, with its own words and with `buttons` in place of "Keep browsing".
 */
export default function GoneOutOfStyle({
  heading = 'This page has gone out of style',
  text = 'The page doesn’t exist. Maybe double check the link? Or use the search above to find what you’re looking for.',
  buttons,
}: {
  heading?: string;
  text?: string;
  buttons?: ReactNode;
}) {
  return (
    <div className="sorry sorry--tinted">
      <SorryIcons />
      <h1>{heading}</h1>
      <p>{text}</p>
      <div className="sorry__buttons">
        {buttons ?? (
          <Link className="wide-button" href="/" data-testid="back-to-home">
            Keep browsing
          </Link>
        )}
      </div>
    </div>
  );
}
