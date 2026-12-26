import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import CarouselHeading from '@/components/ui/carousel-heading';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import { siteHref } from '@/lib/data/links';
import saved from '@/seed/account/radar-boards.json';

type Board = { title: string; href: string; by: string; avatar: string; cover: string; pictures: string[] };

const boards: Board[] = saved;

export default function RadarBoards() {
  if (boards.length === 0) return null;
  return (
    <section>
      <CarouselHeading title="Boards worth a browse" subtitle="See what other people are saving" />
      <ScrollCarousel
        label="a carousel of boards"
        items={boards.map((board) => ({
          key: board.href,
          node: (
            <a className="radar" href={siteHref(board.href)}>
              <span className="radar__collage">
                <span className="radar__cover bitten">
                  <img src={board.cover} alt="" loading="lazy" draggable={false} />
                  <span className="bite" aria-hidden="true">
                    <span className="round">
                      <ArrowRightIcon />
                    </span>
                  </span>
                </span>
                {board.pictures.map((src) => (
                  <img key={src} className="radar__item" src={src} alt="" loading="lazy" draggable={false} />
                ))}
              </span>
              <span className="radar__title">{board.title}</span>
              <span className="radar__by">
                <img src={board.avatar} alt="" />
                {board.by}
              </span>
            </a>
          ),
        }))}
      />
    </section>
  );
}
