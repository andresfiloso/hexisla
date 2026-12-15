import path from 'node:path';
import { withWorkflow } from 'workflow/next';

/** @type {import('next').NextConfig} */
const config = {
  // The workspace packages ship TypeScript source.
  transpilePackages: ['@hexisla/engine', '@hexisla/runner', '@hexisla/agents', '@hexisla/players'],
  turbopack: { root: path.resolve(import.meta.dirname, '../..') },
  devIndicators: false,
  // The demo match is read with a dynamic path, so tracing cannot see it.
  outputFileTracingIncludes: { '/api/**/*': ['./demo/**/*'] },
};

export default withWorkflow(config);
