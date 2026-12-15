import path from 'node:path';

/** @type {import('next').NextConfig} */
export default {
  // The workspace packages ship TypeScript source.
  transpilePackages: ['@hexisla/engine', '@hexisla/runner'],
  turbopack: { root: path.resolve(import.meta.dirname, '../..') },
  devIndicators: false,
};
