// Data for the briefing builder: assembled at build time from the same records the pages
// use, so the briefing carries the same sources, dates and labels. No generation.
import { getCollection } from 'astro:content';
import { publishedClaims } from './published';
import { hrefFor } from './content';
import { effectiveStatus, formatMoney } from './opportunity.js';

export const PURPOSES = [
  { id: 'funding', label: 'Prepare a funding conversation', questions: ['What exactly would the money pay for, and what would change as a result?', 'Which payer\'s mandate fits that, and which clearly do not?', 'What evidence would this funder need to see?', 'Who else must be in the partnership for the proposal to be credible?', 'What is the realistic route: open call, invitation, or relationship?'] },
  { id: 'programme', label: 'Design a programme or intervention', questions: ['Which decision or practice is the programme trying to change, and who controls it?', 'Who is affected, and how will they shape the design?', 'What already exists, and what would this add?', 'Which risks could the programme create for the people it intends to help?', 'How will we know whether it worked?'] },
  { id: 'partnership', label: 'Prepare a partnership meeting', questions: ['What does each partner bring, and what does each need from the partnership?', 'Who is accountable to affected people, and how?', 'Where might partners\' interests conflict?', 'What would make each partner walk away?', 'Who is missing from the table?'] },
  { id: 'research', label: 'Scope research', questions: ['Which decision will the research inform, and who will use it?', 'What is already documented, and where are the gaps?', 'Whose knowledge has been left out of existing evidence?', 'How will affected people be involved and paid for their time?', 'What would change if the findings were surprising?'] },
];

export async function builderData() {
  const issues = (await getCollection('issues')).sort((a, b) => a.data.order - b.data.order).map((i) => ({ id: i.id, title: i.data.title }));
  const sources = Object.fromEntries((await getCollection('sources')).map((s) => [s.id, { label: `${s.data.publisher}${s.data.published ? `, ${s.data.published.slice(0, 7)}` : ''}`, title: s.data.title, url: s.data.url }]));
  // Claims inherit the countries and issues of the pages that cite them.
  const tag = new Map<string, { countries: Set<string>; issues: Set<string> }>();
  for (const t of ['learn', 'minerals', 'countries', 'issues', 'cases', 'updates'] as const) {
    for (const e of await getCollection(t)) {
      const d: any = e.data;
      for (const c of d.claims ?? []) {
        const x = tag.get(c) ?? { countries: new Set(), issues: new Set() };
        (t === 'countries' ? [e.id] : d.countries ?? []).forEach((v: string) => x.countries.add(v));
        (t === 'issues' ? [e.id] : d.issues ?? []).forEach((v: string) => x.issues.add(v));
        tag.set(c, x);
      }
    }
  }
  const known: any[] = (await publishedClaims()).map((c) => ({ text: c.data.text, src: c.data.sources[0], asOf: c.data.asOf, label: 'Reported fact', countries: [...(tag.get(c.id)?.countries ?? [])], issues: [...(tag.get(c.id)?.issues ?? [])] }));
  const dossiers = (await getCollection('dossiers')).filter((d) => !d.data.draft);
  const authority: any[] = [], affected: any[] = [], missing: any[] = [], gaps: any[] = [];
  for (const d of dossiers) {
    const base = { countries: [d.data.country], issues: d.data.issues, dossier: d.data.title, dossierHref: hrefFor('dossiers', d.id) };
    for (const f of d.data.facts) known.push({ text: f.text, src: f.source, label: 'Reported fact', ...base });
    for (const a of d.data.actors.filter((a) => ['decides', 'oversees', 'pays', 'delivers'].includes(a.role))) authority.push({ text: `${a.name}: ${a.what}`, role: a.role, label: a.basis === 'reported' ? 'Reported' : 'Our interpretation', src: a.source ?? null, ...base });
    for (const a of d.data.affected) affected.push({ text: `${a.who}: ${a.how}`, label: a.basis === 'reported' ? 'Reported' : 'Our interpretation', src: a.source ?? null, ...base });
    for (const m of d.data.missing) missing.push({ text: m, ...base });
    for (const g of d.data.gaps) gaps.push({ text: g, ...base });
  }
  const orgs = (await getCollection('organisations')).map((o) => ({ text: `${o.data.name}: ${o.data.role}`, href: hrefFor('organisations', o.id), countries: o.data.countries, issues: o.data.issues, checked: o.data.reviewed }));
  const now = new Date();
  const money: any[] = [];
  for (const p of await getCollection('programmes')) money.push({ text: `${p.data.title}: ${p.data.summary}`, status: p.data.programmeStatus === 'active' ? 'Programme (not an open call)' : `Programme: ${p.data.programmeStatus}`, href: hrefFor('programmes', p.id), countries: p.data.countries, issues: p.data.issues, checked: p.data.lastChecked, src: p.data.sources[0] });
  for (const a of await getCollection('awards')) money.push({ text: `${a.data.title} (${formatMoney(a.data.amount)})`, status: 'Past or running award: a precedent, not a call', href: hrefFor('awards', a.id), countries: a.data.countries, issues: a.data.issues, checked: a.data.lastChecked, src: a.data.sources[0] });
  for (const f of await getCollection('finance')) money.push({ text: `${f.data.title}: ${f.data.purpose}`, status: f.data.recordState === 'open' ? 'Open' : 'Finance record (not an open call)', href: hrefFor('finance', f.id), countries: f.data.countries, issues: f.data.issues, checked: f.data.lastVerified, src: f.data.sources[0] });
  for (const o of await getCollection('opportunities')) money.push({ text: o.data.title, status: effectiveStatus(o.data, now).label, op: { status: o.data.status, deadline: o.data.deadline, opens: o.data.opens, lastChecked: o.data.lastChecked }, href: hrefFor('opportunities', o.id), countries: o.data.countries, issues: o.data.issues, checked: o.data.lastChecked, src: o.data.sources[0] });
  return { issues, sources, known, authority, affected, missing, gaps, orgs, money, purposes: PURPOSES, dossiers: dossiers.map((d) => ({ title: d.data.title, href: hrefFor('dossiers', d.id), country: d.data.country, issues: d.data.issues })) };
}
