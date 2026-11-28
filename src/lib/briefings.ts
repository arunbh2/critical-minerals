import { getCollection } from 'astro:content';
export async function briefingEditions() {
  return (await getCollection('briefings')).filter((b) => !b.data.draft).sort((a, b) => b.data.date.localeCompare(a.data.date));
}
export const KIND_LABEL: Record<string, string> = { policy: 'Policy implementation', award: 'Awarded project', programme: 'Programme', evaluation: 'Evaluation', 'worker-community': 'Workers and communities', opportunity: 'Opportunity' };
