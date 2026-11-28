import type { APIRoute } from 'astro';
import { CHANGES } from '../lib/changelog';
import { briefingEditions } from '../lib/briefings';
import { SITE } from '../../tools/site-text.js';
import { absoluteUrl } from '../lib/url';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const GET: APIRoute = async ({ site }) => {
  const eds = await briefingEditions();
  const self = absoluteUrl('feed.xml', site);
  const home = absoluteUrl('', site);
  const latest = [CHANGES[0]?.date, eds[0]?.data.date].filter(Boolean).sort().at(-1) ?? SITE.corpusReviewed;
  const updated = `${latest}T00:00:00Z`;
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${esc(SITE.name)}: briefing and changes</title>
  <subtitle>${esc(SITE.descriptor)}</subtitle>
  <id>${self}</id>
  <link rel="self" href="${self}"/>
  <link rel="alternate" href="${absoluteUrl('growing/', site)}"/>
  <updated>${updated}</updated>
  <author><name>${esc(SITE.name)}</name><uri>${home}</uri></author>
${eds.map((e) => `  <entry>
    <title>${esc(e.data.title)}</title>
    <id>${absoluteUrl(`briefing/${e.id}/`, site)}</id>
    <link href="${absoluteUrl(`briefing/${e.id}/`, site)}"/>
    <updated>${e.data.date}T00:00:00Z</updated>
    <summary>${esc(e.data.summary)}</summary>
    <content type="text">${esc(e.data.items.map((i) => `${i.title}. ${i.changed}`).join('\n\n'))}</content>
  </entry>`).join('\n')}
${CHANGES.map((c) => `  <entry>
    <title>${esc(c.title)}</title>
    <id>${absoluteUrl(`growing/#${c.id}`, site)}</id>
    <link href="${absoluteUrl(`growing/#${c.id}`, site)}"/>
    <updated>${c.date}T00:00:00Z</updated>
    <summary>${esc(c.summary)}</summary>
  </entry>`).join('\n')}
</feed>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/atom+xml; charset=utf-8' } });
};
