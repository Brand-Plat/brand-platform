// @repo/test-support: the shared test harness (docs/testing/TEST_INFRASTRUCTURE.md section 2). Each piece has its own
// entry point so a unit test loads only what it uses: `.` (property run settings), `./setup` (the Vitest setup file
// that applies them) and `./server-preset` (the NestJS server's Vitest settings).
export { defaultNumRuns, type PropertySettings, propertySettings } from './property.ts';
