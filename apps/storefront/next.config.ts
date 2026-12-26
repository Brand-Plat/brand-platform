import { existsSync } from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from 'next/constants';
import gone from '@/seed/gone.json';
import { demoContentProblem, SECURITY_HEADERS } from './lib/utils/production-rules';

const API = process.env.API_ORIGIN ?? 'http://127.0.0.1:4100';

const config: NextConfig = {
  devIndicators: false,
  agentRules: false,
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: SECURITY_HEADERS }],
  transpilePackages: ['@repo/api-client', '@repo/contracts'],
  rewrites: async () => [{ source: '/api/:path*', destination: `${API}/api/:path*` }],
  redirects: async () =>
    Object.entries(gone.moved as Record<string, string>).map(([from, to]) => ({
      source: from.replace(/\/$/, ''),
      destination: to,
      permanent: false,
    })),
};

export default function storefrontConfig(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD || phase === PHASE_PRODUCTION_SERVER) {
    const problem = demoContentProblem({
      seedFolder: [path.join(process.cwd(), '..', '..', 'seed'), process.env.SEED_DIR].some(
        (dir) => dir && existsSync(dir),
      ),
      mediaOrigins: process.env.SEED_MEDIA_ORIGINS,
      allowed: process.env.DEMO_CONTENT,
    });
    if (problem) throw new Error(problem);
  }
  return { ...config, env: { DEMO_CONTENT: process.env.DEMO_CONTENT === '1' ? '1' : '' } };
}
