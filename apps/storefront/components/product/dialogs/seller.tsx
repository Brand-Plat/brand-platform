import company from '@/content/company.json';

/** Who sells and sends everything in the shop. */
export function Seller() {
  return (
    <div className="plain-dialog">
      <h2>Sold and sent by us</h2>
      <p>
        We buy every item ourselves, check it by hand in our own warehouse, and bring it to you. There are no other
        sellers in the shop.
      </p>
      <ul>
        <li>Checked before it’s sent</li>
        <li>14-day return policy</li>
        <li>Delivered in Addis Ababa</li>
      </ul>
      <p>
        {company.legalName}
        <br />
        {company.address}
        <br />
        <a href={`mailto:${company.email}`}>{company.email}</a>
      </p>
      <p>
        Have a question? See <a href="/faq/">Help and contact</a>.
      </p>
    </div>
  );
}
