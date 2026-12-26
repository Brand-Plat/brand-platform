import { expect, it } from 'vitest';
import { mediaOrigins } from './origins';

it('ends every address with a slash, so a path cannot become part of the host', () => {
  expect([...mediaOrigins('img=https://pictures.example  video=https://films.example/a/')]).toEqual([
    ['img', 'https://pictures.example/'],
    ['video', 'https://films.example/a/'],
  ]);
  expect(mediaOrigins(undefined).size).toBe(0);
});
