import SubscribeButton from './subscribe-button';

/** The stories newsletter: a title in two tones (split after its comma), a line and "Subscribe me", which signs in first. */
export default function SubscribePanel({ title, text }: { title: string; text: string }) {
  return (
    <section className="sky-panel bitten call-panel">
      <div className="sky-panel__words">
        <h2 className="display">
          {title.split(/(?<=,) /).map((part) => (
            <span key={part}>{part} </span>
          ))}
        </h2>
        <p>{text}</p>
      </div>
      <div className="bite bite--left">
        <SubscribeButton />
      </div>
    </section>
  );
}
