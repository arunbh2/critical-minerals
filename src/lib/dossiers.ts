// Shared assembly for dossier pages, the printable briefing and the Markdown download,
// so all three say the same thing from the same record.
import { getCollection } from 'astro:content';
import { publishedClaims } from './published';
import { hrefFor, vocabLabel } from './content';
import { fundingData } from './funding';

export const ROLE_LABEL: Record<string, string> = { decides: 'Decides', pays: 'Pays', delivers: 'Delivers', oversees: 'Oversees', advises: 'Advises or is consulted', affected: 'Affected' };
export const BASIS_LABEL: Record<string, string> = { reported: 'Reported', interpretation: 'Our interpretation', hypothesis: 'Hypothesis to test' };

export async function dossierBundle(id: string) {
  const d = (await getCollection('dossiers')).find((x) => x.id === id)!;
  const sources = new Map((await getCollection('sources')).map((s) => [s.id, s.data]));
  const claims = (await publishedClaims()).filter((c) => d.data.claims.includes(c.id));
  const cases = (await getCollection('cases')).filter((c) => d.data.cases.includes(c.id));
  const country = (await getCollection('countries')).find((c) => c.id === d.data.country);
  const { name } = await fundingData();
  const recordTitle = async (r?: { type: string; id: string }) => {
    if (!r) return null;
    const all = await getCollection(r.type as any);
    const e: any = all.find((x: any) => x.id === r.id);
    return e ? { title: e.data.title, href: hrefFor(r.type as any, r.id) } : null;
  };
  const financing = await Promise.all(d.data.financing.map(async (f) => ({ ...f, link: await recordTitle(f.record) })));
  const srcLabel = (sid: string) => { const s = sources.get(sid); return s ? `${s.publisher}${s.published ? `, ${s.published.slice(0, 4)}` : ''}` : sid; };
  return { d, claims, cases, country, financing, sources, srcLabel, name, vocabLabel };
}

/** The briefing as plain sections, shared by the printable page and the Markdown file. */
export async function briefingFor(id: string, siteUrl: string) {
  const b = await dossierBundle(id);
  const x = b.d.data;
  const authority = x.actors.filter((a) => ['decides', 'oversees', 'pays'].includes(a.role));
  return {
    title: x.title,
    question: x.question,
    reviewed: x.reviewed,
    url: `${siteUrl}dossiers/${id}/`,
    known: [...x.facts.map((f) => ({ text: f.text, src: b.srcLabel(f.source) })), ...b.claims.map((c) => ({ text: c.data.text, src: c.data.sources.slice(0, 2).map(b.srcLabel).join('; ') }))].slice(0, 6),
    authority: authority.map((a) => ({ who: a.name, role: ROLE_LABEL[a.role], what: a.what, basis: BASIS_LABEL[a.basis] })),
    affected: x.affected.map((a) => `${a.who}: ${a.how}`),
    missing: x.missing,
    financing: b.financing.map((f) => ({ payer: f.payer, instrument: f.instrument, status: f.status, basis: BASIS_LABEL[f.basis] })),
    hypothesis: x.financingHypothesis,
    questions: x.questions,
    gaps: x.gaps,
    sources: [...new Set([...x.facts.map((f) => f.source), ...x.sources])].map((s) => { const d = b.sources.get(s); return d ? `${d.publisher}. ${d.title}${d.published ? ` (${d.published})` : ''}. ${d.url}` : s; }),
  };
}

export function briefingMarkdown(br: Awaited<ReturnType<typeof briefingFor>>) {
  const L = [`# ${br.title}`, '', `**Question:** ${br.question}`, '', `Briefing from Critical Minerals. Reviewed ${br.reviewed}. Full dossier: ${br.url}`, '',
    'Labels: "Reported" facts come from a cited source; "Our interpretation" and "Hypothesis to test" are editorial and should be checked before use.', '',
    '## What is known', ...br.known.map((k) => `- ${k.text} (${k.src})`), '',
    '## Who has authority', ...br.authority.map((a) => `- **${a.role}:** ${a.who}. ${a.what} [${a.basis}]`), '',
    '## Who is affected', ...br.affected.map((a) => `- ${a}`), '', '**Whose perspective is missing:**', ...br.missing.map((m) => `- ${m}`), '',
    '## Financing: documented routes and hypotheses', ...br.financing.map((f) => `- ${f.payer} (${f.instrument}): ${f.status} [${f.basis}]`), '', `**Financing hypothesis (to test):** ${br.hypothesis}`, '',
    '## Questions to ask before designing an intervention', ...br.questions.map((q, i) => `${i + 1}. ${q}`), '',
    '## Evidence limits', ...br.gaps.map((g) => `- ${g}`), '',
    '## Sources', ...br.sources.map((s) => `- ${s}`), '',
    '_Edit freely. Keep the labels and sources with anything you reuse._', ''];
  return L.join('\n');
}
