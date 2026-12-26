import type { Metadata } from 'next';
import { getBoard } from '@/lib/data/boards';
import { type BoardQuery, BoardRoute, boardMetadata } from '../board-route';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<BoardQuery> };

const load = async ({ params }: Props) => {
  const id = decodeURIComponent((await params).id);
  return { id, board: getBoard(id) };
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  return boardMetadata((await load(props)).board);
}

export default async function BoardIdRoute(props: Props) {
  const { id, board } = await load(props);
  return <BoardRoute board={board} path={`/boards/${id}/`} query={await props.searchParams} />;
}
