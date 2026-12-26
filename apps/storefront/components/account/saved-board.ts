import boards from '@/seed/account/boards.json';

/** The board every account starts with. */
export const SAVED_BOARD = { name: 'new me', pictures: boards.saved as string[] };
/** Pictures on the tile of what the customer owns. */
export const OWNED_PICTURES = boards.owned as string[];
