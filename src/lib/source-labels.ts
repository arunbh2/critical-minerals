// Readable source labels ("Jakarta Post, 2023") instead of internal ids.
import { getCollection } from 'astro:content';
let cache: Map<string, { label: string; url: string; title: string }> | undefined;
export async function sourceLabels() {
  cache ??= new Map((await getCollection('sources')).map((s) => [s.id, { label: `${s.data.publisher.replace(/\s*\([^)]*\)\s*$/, '')}${s.data.published ? `, ${s.data.published.slice(0, 4)}` : ''}`, url: s.data.url, title: s.data.title }]));
  return cache;
}
