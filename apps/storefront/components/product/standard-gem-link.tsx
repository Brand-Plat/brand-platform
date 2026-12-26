'use client';

/** Opens the page's product standard section and brings it into view. */
export default function StandardGemLink({ label }: { label: string }) {
  const show = () => {
    const section = document.getElementById('product-standard');
    section?.querySelector<HTMLButtonElement>('h2 > [aria-expanded="false"]')?.click();
    section?.scrollIntoView({ behavior: 'smooth' });
  };
  return (
    <button className="product-link" type="button" onClick={show}>
      {label}
    </button>
  );
}
