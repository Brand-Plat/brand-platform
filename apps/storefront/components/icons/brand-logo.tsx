/** The placeholder wordmark, in the headline font. Replace this file when the name and logo are final. */
export default function BrandLogo({ titleId }: { titleId: string }) {
  return (
    <svg
      width="104"
      height="30"
      viewBox="0 0 104 30"
      aria-labelledby={titleId}
      role="img"
      className="logo"
      data-testid="brand-logo"
    >
      <title id={titleId}>Brand home</title>
      <text x="0" y="24" fill="currentColor" textLength="90" lengthAdjust="spacingAndGlyphs">
        brand
      </text>
      <circle cx="98" cy="20.5" r="4.5" />
    </svg>
  );
}
