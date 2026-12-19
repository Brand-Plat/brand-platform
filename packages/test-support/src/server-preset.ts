import swc from 'unplugin-swc';

/**
 * Vitest settings for the NestJS server (ADR-0032 Decision 1): spread into its vitest.config, `{ ...serverPreset() }`.
 * SWC replaces Vite's own transform so decorator metadata is emitted, as the NestJS SWC recipe requires; it reads
 * `emitDecoratorMetadata` from the server's tsconfig.json.
 */
export function serverPreset() {
  // the module type is set so a stray .swcrc cannot change it (NestJS SWC recipe, Vitest section)
  return { plugins: [swc.vite({ module: { type: 'es6' } })] };
}
