// יוצר את הטבלאות. בטוח להרצה חוזרת. רץ אוטומטית לפני כל build.
import { readFileSync } from 'node:fs';
import pg from 'pg';
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) {
  console.log('migrate: DATABASE_URL is not set, skipping (the app will show a setup page)');
  process.exit(0);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query('select pg_advisory_lock(823641)');
  await client.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  console.log('migrate: schema is up to date');
} finally {
  await client.end();
}
