import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { briefingFor, briefingMarkdown } from '../../../lib/dossiers';
import { absoluteUrl } from '../../../lib/url';
export async function getStaticPaths() {
  return (await getCollection('dossiers')).filter((d) => !d.data.draft).map((e) => ({ params: { slug: e.id } }));
}
export const GET: APIRoute = async ({ params, site }) => {
  const br = await briefingFor(params.slug as string, absoluteUrl('', site));
  return new Response(briefingMarkdown(br), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
