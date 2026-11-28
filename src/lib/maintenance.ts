// What was actually checked, computed from the records. Shown beside the intended
// cadence (tools/review-policy.js) so readers can see both.
import { getCollection } from 'astro:content';
import { recordsCheckedAt } from './record-checks';

export async function maintenanceStatus(now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const dates: { reviewed: string; due: string }[] = [];
  for (const t of ['learn', 'minerals', 'countries', 'issues', 'cases', 'updates', 'pathways'] as const) {
    for (const e of await getCollection(t)) dates.push({ reviewed: (e.data as any).reviewed, due: (e.data as any).reviewDue });
  }
  for (const t of ['organisations', 'policies'] as const) for (const e of await getCollection(t)) dates.push({ reviewed: e.data.reviewed, due: e.data.reviewDue });
  for (const e of await getCollection('finance')) dates.push({ reviewed: e.data.lastVerified, due: e.data.reviewDue });
  for (const t of ['programmes', 'awards', 'opportunities'] as const) for (const e of await getCollection(t)) dates.push({ reviewed: e.data.lastChecked, due: e.data.reviewDue });
  const claims = await getCollection('claims');
  const lastClaimCheck = claims.map((c) => c.data.checkedAt).filter(Boolean).sort().at(-1) ?? null;
  const lastReview = dates.map((d) => d.reviewed).sort().at(-1) ?? null;
  const thirty = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
  return {
    records: dates.length,
    overdue: dates.filter((d) => d.due <= today).length,
    reviewedLast30: dates.filter((d) => d.reviewed >= thirty).length,
    lastReview,
    lastClaimCheck,
    lastPassageCheck: recordsCheckedAt,
  };
}
