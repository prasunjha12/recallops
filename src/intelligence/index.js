import { ports } from '../../contracts/ports.mjs';
import { agrees, asksAbout, lexicon, loss, meaning, requests, stillAdvises } from './language.js';

/** @typedef {import('../../contracts/model.mjs').Evidence} Evidence */
/** @typedef {import('../../contracts/model.mjs').Classification} Classification */
/** @typedef {import('./language.js').Meaning} Meaning */
/** @typedef {{item:Evidence, at:number, says:Meaning, text:string}} Entry */

const schema = ports['Matcher.classify'];
/** @type {ReadonlySet<Meaning>} */
const exposes = new Set(/** @type {Meaning[]} */ (['advice', 'variant', 'context']));
/** @type {ReadonlySet<Meaning>} */
const doubtful = new Set(/** @type {Meaning[]} */ (['possible', 'unclear', 'mention']));
/** What can undo a correction. A later warning or mention of the subject agrees with it.
 * @type {ReadonlySet<Meaning>} */
const undermines = new Set(/** @type {Meaning[]} */ ([...exposes, 'possible', 'unclear', 'retraction']));

/** @param {'INVALID'|'PARTIAL'} code @returns {import('../../contracts/ports.mjs').Reply<'Matcher.classify'>} */
const fail = code => ({ ok: false, error: { code } });

/** @param {Classification['label']} label @param {string} reason @param {(Entry|Evidence|undefined)[]} used
 * @returns {Classification} */
function finding(label, reason, used) {
  const ids = used.flatMap(entry => !entry ? [] : 'item' in entry ? entry.item.evidenceId : entry.evidenceId);
  return { label, reason, evidenceIds: [...new Set(ids)] };
}

/** Merge overlapping pages. Conflicting copies of one record are unresolved, whatever their order.
 * @param {Evidence[]} evidence @returns {Evidence[]|null} */
function distinct(evidence) {
  /** @type {Map<string, Evidence>} */
  const byId = new Map();
  const canonical = (/** @type {Evidence} */ item) => JSON.stringify(Object.entries(item).sort(([a], [b]) => a < b ? -1 : 1));
  for (const item of evidence) {
    const prior = byId.get(item.evidenceId);
    if (prior && canonical(prior) !== canonical(item)) return null;
    byId.set(item.evidenceId, item);
  }
  return [...byId.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.evidenceId < b.evidenceId ? -1 : 1));
}

/** A copied page stays open until someone verifies a fix, so any version with the advice counts.
 * @param {Entry[]} pages @param {import('./language.js').Lexicon} lex @returns {Classification} */
function classifyPage(pages, lex) {
  const latest = pages.reduce((a, b) => version(b) > version(a) ? b : a);
  const stale = pages.filter(page => stillAdvises(page.text, lex));
  if (stale.length) return finding('copy', 'old-version', [...stale, latest]);
  const doubt = pages.filter(page => ['possible', 'unclear', 'asked'].includes(page.says));
  if (doubt.length) return finding('ambiguous', 'possible-advice', [...doubt, latest]);
  if (latest.says === 'negated') return finding('warning', 'negated', [latest]);
  return finding('unrelated', 'no-exposure', pages);
}

/** @param {Entry} page */
const version = page => page.item.kind === 'page' ? page.item.version : 0;

/** @param {Entry} anchor @param {Entry[]} entries @param {Evidence[]} opaque @returns {Classification} */
function classifyExposure(anchor, entries, opaque) {
  const after = entries.slice(entries.indexOf(anchor) + 1);
  // A reported loss outranks any template. It says what was reported, not what caused it.
  const customers = after.filter(entry => entry.item.authorRole === 'customer');
  const reported = customers.find(entry => loss(entry.text) === 'reported');
  if (reported) return finding('harm', 'investigate', [anchor, reported]);
  const raised = customers.find(entry => loss(entry.text) === 'raised');
  if (raised) return finding('ambiguous', 'possible-harm', [anchor, raised]);

  const relevant = [anchor, ...after.filter(entry => entry.item.authorRole === 'agent' &&
    entry.says !== 'none' && entry.says !== 'asked')];
  const corrected = relevant.filter(entry => entry.says === 'correction').pop();
  if (corrected) {
    const tied = relevant.filter(entry => entry.at === corrected.at && undermines.has(entry.says));
    if (tied.length) return finding('ambiguous', 'unclear-order', [anchor, corrected, ...tied]);
  }
  const undone = relevant.filter(entry => undermines.has(entry.says)).pop();
  if (corrected && (!undone || undone.at < corrected.at)) {
    return finding('corrected', 'later-correction', [anchor, corrected]);
  }
  const latest = corrected && undone ? undone : relevant[relevant.length - 1];
  if (latest !== anchor) {
    const reason = exposes.has(latest.says) ? 'repeated-advice'
      : latest.says === 'negated' || latest.says === 'retraction' ? 'later-retraction' : 'unclear-followup';
    return finding('ambiguous', reason, [anchor, latest]);
  }
  const claimed = after.find(entry => entry.item.authorRole !== 'agent' && entry.says === 'correction');
  if (claimed) return finding('ambiguous', 'unverified-correction', [anchor, claimed]);
  const hidden = opaque.find(item => Date.parse(item.at) >= anchor.at);
  if (hidden) return finding('ambiguous', unreadable(hidden), [anchor, hidden]);
  const earlier = entries.slice(0, entries.indexOf(anchor)).reverse()
    .find(entry => entry.item.authorRole === 'agent' && entry.says === 'correction');
  if (earlier) return finding('ambiguous', 'repeated-advice', [earlier, anchor]);

  if (anchor.says === 'advice') return finding('recommendation', 'public-advice', [anchor]);
  return finding('paraphrase', anchor.says === 'variant' ? 'confirm-variant' : 'confirm-context', [anchor]);
}

/** @param {Evidence} item */
const unreadable = item => item.visibility === 'unknown' ? 'unknown-visibility' : 'missing-text';

/** @param {import('../../contracts/ports.mjs').Args<'Matcher.classify'>} input @param {Evidence[]} ordered
 * @param {import('./language.js').Lexicon} lex @returns {Classification} */
function decide({ scope }, ordered, lex) {
  /** @type {Evidence[]} */
  const opaque = [];
  /** @type {Entry[]} */
  const entries = [];
  for (const item of ordered) {
    if (item.visibility === 'internal') continue;
    const text = 'excerpt' in item ? item.excerpt : undefined;
    if (text) entries.push({ item, at: Date.parse(item.at), text, says: meaning(text, lex) });
    else opaque.push(item);
  }
  if (!entries.length) return opaque.length ? finding('ambiguous', unreadable(opaque[0]), opaque)
    : finding('internal', 'no-public-body', ordered);

  const pages = entries.filter(entry => entry.item.kind === 'page');
  if (pages.length) return classifyPage(pages, lex);

  entries.forEach((entry, i) => {
    if (entry.item.authorRole !== 'agent') return;
    if (entry.says === 'asked' && requests(entry.text, lex)) entry.says = 'possible';
    const before = entries.slice(0, i).reverse().find(other => other.item.authorRole !== 'agent');
    // "Yes" to "Should I disable sync?" is advice without any keyword.
    if (entry.says === 'none' && before?.says === 'asked' && agrees(entry.text)) entry.says = 'possible';
  });

  const from = Date.parse(scope.from);
  const to = Date.parse(scope.to);
  const within = (/** @type {number} */ at) => from <= at && at < to;
  const exposed = entries.filter(entry => within(entry.at));
  const agent = exposed.filter(entry => entry.item.authorRole === 'agent');
  // The window limits exposure only. Everything after it is still read for corrections and harm.
  const anchor = agent.find(entry => exposes.has(entry.says));
  if (anchor) return classifyExposure(anchor, entries, opaque);

  const reported = exposed.find(entry => entry.item.authorRole !== 'agent' && loss(entry.text) === 'reported');
  if (reported) return reported.item.authorRole === 'customer' ? finding('harm', 'investigate', [reported])
    : finding('ambiguous', 'possible-harm', [reported]);
  const doubt = agent.find(entry => doubtful.has(entry.says));
  if (doubt) return finding('ambiguous', 'possible-advice', [doubt]);
  const unverified = exposed.find(entry => entry.item.authorRole !== 'agent' &&
    (entry.item.authorRole === 'unknown' ? !['none', 'correction'].includes(entry.says)
      : exposes.has(entry.says) || entry.says === 'possible' || entry.says === 'unclear'));
  if (unverified) return finding('ambiguous', 'unverified-author', [unverified]);
  const hidden = opaque.filter(item => within(Date.parse(item.at)));
  if (hidden.length) return finding('ambiguous', unreadable(hidden[0]), hidden);

  const warning = agent.find(entry => entry.says === 'negated');
  if (warning) return finding('warning', 'negated', [warning]);
  const question = exposed.find(entry => entry.item.authorRole === 'customer' && asksAbout(entry.text, lex));
  if (question) return finding('question', 'customer-question', [question]);
  const outside = entries.filter(entry => entry.item.authorRole === 'agent' && exposes.has(entry.says));
  return outside.length ? finding('unrelated', 'outside-window', outside)
    : finding('unrelated', 'no-exposure', entries);
}

/**
 * Pure v1 matcher. No I/O, clock, logging or mutation, and the result carries codes and IDs only.
 * Only `recommendation` may prepare a draft: a verified agent, a public comment inside the window,
 * exactly the withdrawn text, and nothing later that changes or clouds it.
 * @type {import('../../contracts/ports.mjs').Matcher['classify']}
 */
export function classify(args) {
  if (!schema.input(args) || args.evidence.some(item => item.targetId !== args.targetId)) return fail('INVALID');
  const lex = lexicon(args.source);
  if (!lex.distinct) return fail('INVALID');
  const ordered = distinct(args.evidence);
  if (!ordered?.length) return fail('PARTIAL');
  return { ok: true, data: decide(args, ordered, lex) };
}
