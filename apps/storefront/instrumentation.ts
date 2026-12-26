export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { startLive } = await import('@/lib/data/live');
  await startLive();
}
