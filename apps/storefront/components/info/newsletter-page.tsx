/** The newsletter's own page: the footer opens with the sign-up, so the page adds only its heading. */
export default function NewsletterPage() {
  return (
    <main id="main-content" tabIndex={-1}>
      <h1 className="brand-sr-only">Newsletter</h1>
    </main>
  );
}
