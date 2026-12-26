/** Who made it, and what to do when something is wrong with it. */
export function Manufacturing({ brand }: { brand: string }) {
  return (
    <div className="plain-dialog">
      <h2>Manufacturing details</h2>
      <p>
        Made by or for {brand}. The label sewn into the item, or printed on its box, says where it was made and how to
        care for it.
      </p>
      <p>
        <a href="/faq/Returns-and-Refunds/what-if-my-item-is-damaged-or-defective.html">Something wrong with it?</a>
        <br />
        <a href="/faq/">Help and contact</a>
      </p>
    </div>
  );
}
