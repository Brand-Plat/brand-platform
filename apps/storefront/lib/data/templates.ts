import 'server-only';
import { cache } from 'react';
import notes from '@/content/account/notes.json';
import sponsors from '@/seed/stories/sponsors.json';

export type AccountNotes = typeof notes;
export type StorySponsors = Record<string, string>;

export const getAccountNotes = cache((): AccountNotes => notes);
/** Each sponsored story's sponsor, by the story's entity id. */
export const getStorySponsors = cache((): StorySponsors => sponsors);
