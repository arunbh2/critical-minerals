// Editorial review cadence: the single source for every maintenance statement on the
// site (homepage, methodology, AI files) and for the content-health report. This is
// intended cadence for one accountable editor. What was actually checked is computed
// from the records (src/lib/maintenance.ts), never asserted here.
export const REVIEW_DAYS = {
  opportunityActive: 7,       // open calls, vacancies and tenders
  opportunityNearDeadline: 3, // within NEAR_DEADLINE_DAYS of a deadline
  opportunityRolling: 30,
  programme: 91,              // programmes and funders
  funder: 91,
  award: 182,
  policy: 91,
  profile: 91,                // country, mineral and organisation records
  evergreen: 182,             // explainers, issues, cases and career pathways
  briefing: 14,               // the fortnightly briefing
};
export const NEAR_DEADLINE_DAYS = 14;
export const AUTOMATED = {
  sourceCheck: 'Each month, and whenever research files change: cited sources are fetched and recorded passages located again.',
  linkCheck: 'Each week: every external link is checked.',
  contentHealth: 'Each week: a review queue is generated and, when something is due, one issue is opened for the editor.',
};

const label = (d) => (d <= 3 ? 'every few days' : d <= 7 ? 'every week' : d <= 14 ? 'every two weeks' : d <= 31 ? 'every month' : d <= 92 ? 'every three months' : d <= 183 ? 'every six months' : 'every year');

/** Plain-language cadence lines, in the order readers need them. */
export const CADENCE = [
  { what: 'Open calls, vacancies and tenders', every: `${label(REVIEW_DAYS.opportunityActive)}, and every ${REVIEW_DAYS.opportunityNearDeadline} days in the last ${NEAR_DEADLINE_DAYS} days before a deadline` },
  { what: 'Rolling calls', every: label(REVIEW_DAYS.opportunityRolling) },
  { what: 'Programmes, funders and policy records', every: label(REVIEW_DAYS.programme) },
  { what: 'Country, mineral and organisation records', every: label(REVIEW_DAYS.profile) },
  { what: 'Awards', every: label(REVIEW_DAYS.award) },
  { what: 'Explainers, issues, cases and career pathways', every: `${label(REVIEW_DAYS.evergreen)}, or sooner on a material change` },
  { what: 'Briefing', every: label(REVIEW_DAYS.briefing) },
];
export const CADENCE_SHORT = `Opportunities ${label(REVIEW_DAYS.opportunityActive)}, programmes and funders ${label(REVIEW_DAYS.programme)}, explainers ${label(REVIEW_DAYS.evergreen)}`;
