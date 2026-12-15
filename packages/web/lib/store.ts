/** Where matches live: JSONL files locally, a Redis list per match when deployed. */
import { readdirSync } from 'node:fs';
import { appendFile, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Redis } from '@upstash/redis';
import type { MatchSummary } from './types.ts';

const LOCAL_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), '../../data');
const DEMO_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), 'demo');

function hasMatches(dir: string): boolean {
  try {
    return readdirSync(/*turbopackIgnore: true*/ dir).some((f) => f.endsWith('.jsonl'));
  } catch {
    return false;
  }
}

/** HEXISLA_DATA wins; else the repo's `data/`; else the bundled demo match. */
export const DATA_DIR = process.env.HEXISLA_DATA ?? (hasMatches(LOCAL_DIR) ? LOCAL_DIR : DEMO_DIR);

export interface RawMatch {
  text: string;
  ageMs: number;
}

export interface Store {
  ids(): Promise<string[]>;
  read(id: string): Promise<RawMatch | null>;
  /** Writing only works where the store is writable: not on the demo folder. */
  append(id: string, rows: object[]): Promise<void>;
  /** Small state a running match needs to resume, such as what each agent remembers. */
  meta(id: string): Promise<Record<string, unknown> | null>;
  setMeta(id: string, meta: Record<string, unknown>): Promise<void>;
  /** A finished match never changes, so its summary is kept and not rebuilt from every row. */
  summary(id: string): Promise<MatchSummary | null>;
  setSummary(id: string, summary: MatchSummary): Promise<void>;
}

const jsonl = (rows: object[]) => rows.map((r) => `${JSON.stringify(r)}\n`).join('');

export function fileStore(dir: string): Store {
  const file = (id: string, ext = 'jsonl') => path.join(/*turbopackIgnore: true*/ dir, `${id}.${ext}`);
  return {
    async ids() {
      const files = await readdir(/*turbopackIgnore: true*/ dir).catch(() => [] as string[]);
      return files.filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -6));
    },
    async read(id) {
      try {
        const [text, info] = await Promise.all([readFile(file(id), 'utf8'), stat(file(id))]);
        return { text, ageMs: Date.now() - info.mtimeMs };
      } catch {
        return null;
      }
    },
    async append(id, rows) {
      await mkdir(dir, { recursive: true });
      await appendFile(file(id), jsonl(rows));
    },
    async meta(id) {
      return readFile(file(id, 'meta.json'), 'utf8').then(JSON.parse, () => null);
    },
    async setMeta(id, meta) {
      await mkdir(dir, { recursive: true });
      await writeFile(file(id, 'meta.json'), JSON.stringify(meta));
    },
    async summary() {
      return null;
    },
    async setSummary() {},
  };
}

const INDEX = 'hexisla:matches';

/** The index scores each match by its last write, so a stalled match can be told from a live one. */
export function redisStore(redis: Redis): Store {
  const rowsKey = (id: string) => `hexisla:match:${id}`;
  return {
    async ids() {
      return redis.zrange<string[]>(INDEX, 0, -1);
    },
    async read(id) {
      const [rows, score] = await Promise.all([redis.lrange<object>(rowsKey(id), 0, -1), redis.zscore(INDEX, id)]);
      if (rows.length === 0) return null;
      return { text: jsonl(rows), ageMs: score === null ? Infinity : Date.now() - score };
    },
    async append(id, rows) {
      if (rows.length === 0) return;
      await redis.rpush(rowsKey(id), ...rows);
      await redis.zadd(INDEX, { score: Date.now(), member: id });
    },
    async meta(id) {
      return redis.get<Record<string, unknown>>(`${rowsKey(id)}:meta`);
    },
    async setMeta(id, meta) {
      await redis.set(`${rowsKey(id)}:meta`, meta);
    },
    async summary(id) {
      return redis.get<MatchSummary>(`${rowsKey(id)}:summary`);
    },
    async setSummary(id, summary) {
      await redis.set(`${rowsKey(id)}:summary`, summary);
    },
  };
}

function redisFromEnv(): Redis | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? new Redis({ url, token }) : null;
}

let cached: Store | undefined;
export function getStore(): Store {
  if (!cached) {
    const redis = redisFromEnv();
    cached = redis ? redisStore(redis) : fileStore(DATA_DIR);
  }
  return cached;
}
