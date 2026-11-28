// Shared fetching and matching for the source checks (claims and records).
import { normalise } from './research-lib.js';

export const UA = 'Mozilla/5.0 (compatible; CriticalMineralsSourceCheck/1.0; public-interest fact check)';

export function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&lsquo;/g, "'").replace(/&ndash;|&mdash;/g, '-')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

export async function pdfToText(buf) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true }).promise;
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const c = await page.getTextContent();
    text += ' ' + c.items.map((it) => it.str).join(' ');
  }
  return text;
}

export async function fetchText(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const res = await fetch(url, { redirect: 'follow', signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: 'text/html,application/pdf;q=0.9,*/*;q=0.8' } });
    const type = res.headers.get('content-type') ?? '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (!res.ok) return { status: res.status, type, finalUrl: res.url, text: '' };
    const isPdf = type.includes('pdf') || buf.subarray(0, 5).toString() === '%PDF-';
    const text = isPdf ? await pdfToText(buf) : htmlToText(buf.toString('utf8'));
    return { status: res.status, type: isPdf ? 'application/pdf' : type, finalUrl: res.url, text };
  } catch (e) {
    return { status: 0, type: '', finalUrl: url, text: '', error: e.name === 'AbortError' ? 'timeout' : e.message };
  } finally { clearTimeout(timer); }
}

// Terms match as whole words, so "60" never matches inside "46300". "a | b" accepts
// either spelling; a trailing * marks a deliberate prefix match ("suspen*").
export function findTerm(text, term) {
  for (const alt of term.split('|').map((x) => x.trim()).filter(Boolean)) {
    const prefix = alt.endsWith('*');
    const nt = normalise(prefix ? alt.slice(0, -1) : alt);
    const esc = nt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?<![a-z0-9])${esc}${prefix ? '' : '(?![a-z0-9])'}`);
    const m = re.exec(text);
    if (m) return { at: m.index, matched: m[0] };
  }
  return null;
}


/**
 * A source that cannot be read this run (blocked, timed out, error page) is not evidence
 * that its passage has gone. Carry forward the last successful reading of that source,
 * for up to maxDays since it was last read, and mark it as carried forward. A source that
 * was read and no longer contains a term is never carried forward.
 */
export function carryForward(prev, current, maxDays = 90) {
  if (!prev?.results) return current;
  const readable = (r) => r && r.status === 200 && r.textLength >= 200;
  const now = Date.parse(current.checkedAt);
  const results = current.results.map((r) => {
    if (readable(r)) return { ...r, lastReadAt: current.checkedAt };
    const p = prev.results.find((x) => x.source === r.source);
    const lastReadAt = p?.lastReadAt ?? (readable(p) ? prev.checkedAt : null);
    const pReadableChecks = p && (readable(p) || p.carriedForwardFrom) ? p.checks : null;
    if (!lastReadAt || !pReadableChecks) return r;
    if ((now - Date.parse(lastReadAt)) / 86400000 > maxDays) return { ...r, carryForwardExpired: lastReadAt };
    return { ...r, checks: pReadableChecks, carriedForwardFrom: lastReadAt, lastReadAt };
  });
  return { ...current, results };
}
