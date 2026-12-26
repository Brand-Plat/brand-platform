export const hashOf = async (file: Blob) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

/** Puts a file where the API said it should go. */
export async function putFile(file: Blob, to: { uploadUrl: string; uploadHeaders: Record<string, unknown> }) {
  const answer = await fetch(to.uploadUrl, {
    method: 'PUT',
    headers: to.uploadHeaders as Record<string, string>,
    body: file,
  });
  if (!answer.ok) throw new Error('The file didn’t arrive. Try again.');
}

/** The kinds of picture a person may set of themselves. */
export const FACES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type FaceType = (typeof FACES)[number];
type Place = { pictureId: string; uploadUrl: string; uploadHeaders: Record<string, unknown> };

/** Sends someone's own picture; `reserve` asks the API for its place. */
export async function sendFace(
  file: File,
  reserve: (body: { mimeType: FaceType; bytes: number; sha256: string }) => Promise<Place>,
): Promise<string> {
  const mimeType = FACES.find((t) => t === file.type);
  if (!mimeType) throw new Error('Choose a JPEG, PNG or WebP picture.');
  const place = await reserve({ mimeType, bytes: file.size, sha256: await hashOf(file) });
  await putFile(file, place);
  return place.pictureId;
}
