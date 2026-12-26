export default function SuggestedCreators({
  title = 'Same taste, new faces',
  line = 'Creators you may like just as much',
  creators,
}: {
  title?: string;
  line?: string;
  creators: { id: string; name: string; href: string; avatar: string }[];
}) {
  return (
    <section className="suggested">
      <h2 className="section-title">{title}</h2>
      {line && <p className="section-heading__line">{line}</p>}
      <ul role="list">
        {creators.map((creator) => (
          <li key={creator.id}>
            <a href={creator.href}>
              <img draggable={false} src={creator.avatar} alt="" loading="lazy" />
              <span>{creator.name}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
