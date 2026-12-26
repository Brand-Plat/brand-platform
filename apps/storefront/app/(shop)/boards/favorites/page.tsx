import type { Metadata } from 'next';
import { favouritesBoard } from '@/lib/data/boards';
import { type BoardQuery, BoardRoute, boardMetadata } from '../board-route';

type Props = { searchParams: Promise<BoardQuery> };

const load = async ({ searchParams }: Props) => {
  const p = (await searchParams).p;
  return favouritesBoard(Array.isArray(p) ? p : p ? [p] : []);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  return boardMetadata(await load(props));
}

export default async function FavouritesBoardRoute(props: Props) {
  return <BoardRoute board={await load(props)} path="/boards/favorites/" query={await props.searchParams} />;
}
