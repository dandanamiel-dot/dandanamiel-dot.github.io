import { sleep } from 'workflow';

async function schedule(id: string, key: string) { 'use step'; return (await import('@/lib/send')).scheduleOf(id, key); }
async function begin(id: string, key: string) { 'use step'; return (await import('@/lib/send')).begin(id, key); }
async function batch(id: string, key: string) { 'use step'; return (await import('@/lib/send')).sendBatch(id, key); }
async function finish(id: string, key: string) { 'use step'; await (await import('@/lib/send')).finish(id, key); }

/** מחכה למועד, שולח במנות, ונרדם לבד כשנגמרת המכסה היומית. שורד קריסות ופריסות. */
export async function campaignWorkflow(id: string, key: string) {
  'use workflow';
  const s = await schedule(id, key);
  if (!s.active) return;
  if (s.at) await sleep(new Date(s.at));
  if (!(await begin(id, key))) return;
  while (true) {
    const r = await batch(id, key);
    if (r.done) break;
    if (r.waitMs) await sleep(r.waitMs);
  }
  await finish(id, key);
}
