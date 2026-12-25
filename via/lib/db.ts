import pg from 'pg';

const g = globalThis as unknown as { __viaPool?: pg.Pool };
export const dbUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
export const hasDb = () => !!dbUrl();

function pool() {
  if (!hasDb()) throw new Error('DATABASE_URL is not set');
  g.__viaPool ??= new pg.Pool({ connectionString: dbUrl(), max: 5, idleTimeoutMillis: 10_000 });
  return g.__viaPool;
}

type Row = Record<string, any>;
export async function q<T extends Row = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await pool().query<T>(text, params)).rows;
}
export async function one<T extends Row = Row>(text: string, params: unknown[] = []): Promise<T | undefined> {
  return (await q<T>(text, params))[0];
}
export async function tx<T>(fn: (query: typeof q) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query('begin');
    const out = await fn((async (t: string, p: unknown[] = []) => (await c.query(t, p)).rows) as typeof q);
    await c.query('commit');
    return out;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}
export const isUuid = (s: unknown): s is string =>
  typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
