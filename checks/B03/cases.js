import { correctionText } from '../../contracts/model.mjs';
import { comment, keys, page, pageEvidence, source, threads } from '../../fixtures/v1.mjs';

// B03 labeled decision matrix. Synthetic text only. Expectations are written by hand, not derived from the code.
const { oldText, replacement, variants: [variant] } = source();
const T = 'DEMO-1';
const inside = '2026-12-02T01:00:00Z';
export const days = n => `2026-12-${String(n).padStart(2, '0')}T02:00:00Z`;
let n = 0;
/** One thread, one day apart from 2 December unless a time is given. */
export function thread(...lines) {
  return lines.map(([role, text, at, visibility], i) =>
    comment(T, `m${i + 1}`, text, role, at ?? days(2 + i), visibility ?? 'public'));
}
const row = (group, name, evidence, label, reason, ids) =>
  ({ id: `${group}${++n}`, group, name, evidence, label, reason, ids, targetId: evidence[0].targetId });
const alias = (name, title, label, reason, ids) =>
  ({ ...row('fixture-', title, threads().get(keys[name]).flat(), label, reason, ids), id: name });

export const matrix = [
  alias('A', 'closed advice plus internal note', 'recommendation', 'public-advice', ['c1']),
  alias('B', 'agent warning', 'warning', 'negated', ['b1']),
  alias('C', 'customer question', 'question', 'customer-question', ['c3']),
  alias('E', 'correction after the window', 'corrected', 'later-correction', ['e1', 'e2']),
  alias('F', 'listed paraphrase', 'paraphrase', 'confirm-variant', ['f1']),
  alias('H', 'customer reports missing records', 'harm', 'investigate', ['h1']),
  alias('I', 'internal note only', 'internal', 'no-public-body', ['DEMO-9-note']),
  alias('J', 'open advice plus internal note', 'recommendation', 'public-advice', ['j1']),
  alias('X', 'unknown author', 'ambiguous', 'unverified-author', ['x1']),
  { ...row('fixture-', 'stale copied page', [pageEvidence(page('D', '2026-12-21T00:00:00Z'))], 'copy', 'old-version', ['D-1']), id: 'D' },

  // Negation
  ...[
    `Do not ${oldText.toLowerCase()}`, `Don't ${variant.toLowerCase()}`, 'Never turn off auto-sync.',
    'Please don’t disable automatic sync.', 'Avoid disabling automatic sync.',
    'We do not recommend that you disable automatic sync.',
    'There is no need to disable automatic sync.', 'Do not switch off automatic sync.'
  ].map(text => row('negation-', text, thread(['agent', text]), 'warning', 'negated', ['m1'])),
  ...[
    `Do not hesitate to ${oldText.toLowerCase()}`, `Do not forget to ${variant.toLowerCase()}`,
    'Do not disable automatic sync unless support asks you to.', `If sync does not work, ${oldText.toLowerCase()}`,
    'Do not disable automatic sync on 5.0. Disable automatic sync on 4.2.',
    `${oldText.slice(0, -1)} is no longer recommended.`, 'Do not keep automatic sync enabled.',
    `Our old article was wrong. It said: ${oldText}`
  ].map(text => row('negation-', text, thread(['agent', text]), 'ambiguous', 'possible-advice', ['m1'])),

  row('negation-', 'warning wrapped across lines', thread(['agent', 'Do NOT disable\nautomatic sync.']), 'warning', 'negated', ['m1']),

  // Wording. Only the exact withdrawn text, give or take courtesies, case and punctuation, is eligible.
  ...[`Hi there, please ${oldText.toLowerCase()} Thanks!`, oldText.toUpperCase(), oldText.replace(/ /g, '  ').replace('.', '')]
    .map(text => row('wording-', text, thread(['agent', text]), 'recommendation', 'public-advice', ['m1'])),
  row('wording-', 'exact advice inside a longer reply', thread(['agent', `Hi Sam, ${oldText} This helps until the fix ships.`]),
    'paraphrase', 'confirm-context', ['m1']),
  ...['Please switch off automatic sync for now.', 'Turn auto-sync off.', 'Just refresh manually every 24 hours.',
    'We have disabled automatic sync for you.', 'Uncheck automatic sync.', 'Set sync to manual and refresh once a day.', `Could you ${oldText.toLowerCase().slice(0, -1)}?`,
    'Can you disable automatic sync?']
    .map(text => row('wording-', text, thread(['agent', text]), 'ambiguous', 'possible-advice', ['m1'])),
  ...['Thanks, we are looking into it.', 'Did you disable automatic sync?', replacement, 'Please disable your VPN.', 'This is an automatic reply.']
    .map(text => row('wording-', text, thread(['agent', text]), 'unrelated', 'no-exposure', ['m1'])),

  ...[`"${oldText}"`, `> ${oldText}`]
    .map(text => row('wording-', text, thread(['agent', text]), 'paraphrase', 'confirm-context', ['m1'])),

  // Provenance and visibility
  row('provenance-', 'customer repeats the advice', thread(['customer', oldText]), 'ambiguous', 'unverified-author', ['m1']),
  row('provenance-', 'unknown author warns', thread(['unknown', 'Do not disable automatic sync.']), 'ambiguous', 'unverified-author', ['m1']),
  row('provenance-', 'agent advice after a customer quote', thread(['customer', oldText], ['agent', oldText]),
    'recommendation', 'public-advice', ['m2']),
  row('provenance-', 'unknown visibility only', thread(['agent', oldText, inside, 'unknown']), 'ambiguous', 'unknown-visibility', ['m1']),
  row('provenance-', 'advice, then a reply of unknown visibility', thread(['agent', oldText], ['agent', replacement, days(3), 'unknown']),
    'ambiguous', 'unknown-visibility', ['m1', 'm2']),
  row('provenance-', 'internal correction does not reach the customer', thread(['agent', oldText], ['agent', replacement, days(3), 'internal']),
    'recommendation', 'public-advice', ['m1']),
  row('provenance-', 'unverified author posts the correction', thread(['agent', oldText], ['unknown', correctionText(source())]),
    'ambiguous', 'unverified-correction', ['m1', 'm2']),

  // Questions
  row('question-', 'question and a warning in reply', thread(['customer', 'Should I disable sync?'], ['agent', 'Do not disable automatic sync.']),
    'warning', 'negated', ['m2']),
  row('question-', 'question answered with yes', thread(['customer', 'Should I disable sync?'], ['agent', 'Yes, go ahead.']),
    'ambiguous', 'possible-advice', ['m2']),
  row('question-', 'question without a question mark', thread(['customer', 'Should I turn off auto-sync']), 'question', 'customer-question', ['m1']),
  row('question-', 'off-topic question', thread(['customer', 'How do I export a report?']), 'unrelated', 'no-exposure', ['m1']),

  // Chronology
  row('chronology-', 'approved template after the window', thread(['agent', oldText], ['agent', correctionText(source()), days(21)]),
    'corrected', 'later-correction', ['m1', 'm2']),
  row('chronology-', 'warning plus replacement in one reply', thread(['agent', oldText], ['agent', `Do not disable automatic sync. ${replacement}`]),
    'corrected', 'later-correction', ['m1', 'm2']),
  row('chronology-', 'repeated advice after correction', thread(['agent', oldText], ['agent', replacement], ['agent', oldText]),
    'ambiguous', 'repeated-advice', ['m1', 'm3']),
  row('chronology-', 'paraphrase repeated after correction', thread(['agent', oldText], ['agent', replacement], ['agent', variant, days(21)]),
    'ambiguous', 'repeated-advice', ['m1', 'm3']),
  row('chronology-', 'corrected again after a repeat', thread(['agent', oldText], ['agent', replacement], ['agent', oldText], ['agent', replacement]),
    'corrected', 'later-correction', ['m1', 'm4']),
  row('chronology-', 'correction came before the advice', thread(['agent', replacement], ['agent', oldText]),
    'ambiguous', 'repeated-advice', ['m1', 'm2']),
  row('chronology-', 'retraction without replacement, outside the window', thread(['agent', oldText], ['agent', 'Please ignore my earlier advice.', days(21)]),
    'ambiguous', 'later-retraction', ['m1', 'm2']),
  row('chronology-', 'warning outside the window', thread(['agent', oldText], ['agent', 'Do not disable automatic sync.', days(21)]),
    'ambiguous', 'later-retraction', ['m1', 'm2']),
  ...['Please re-enable automatic sync.', 'Keep automatic sync enabled.', 'Actually, leave sync on.', `Correction: ${replacement}`]
    .map(text => row('chronology-', `partial fix: ${text}`, thread(['agent', oldText], ['agent', text]), 'ambiguous', 'unclear-followup', ['m1', 'm2'])),
  row('chronology-', 'agent asks to undo the step', thread(['agent', oldText], ['agent', 'Please undo the previous step.']),
    'ambiguous', 'later-retraction', ['m1', 'm2']),
  row('chronology-', 'warning after the correction agrees with it', thread(['agent', oldText], ['agent', replacement], ['agent', 'Do not disable automatic sync.']),
    'corrected', 'later-correction', ['m1', 'm2']),
  row('chronology-', 'closing note after the correction', thread(['agent', oldText], ['agent', replacement], ['agent', 'Sync looks healthy, closing this.']),
    'corrected', 'later-correction', ['m1', 'm2']),
  row('chronology-', 'correction with an extra condition', thread(['agent', oldText], ['agent', `${replacement} If that fails, turn off auto-sync.`]),
    'ambiguous', 'unclear-followup', ['m1', 'm2']),
  row('chronology-', 'old and new text together', thread(['agent', oldText], ['agent', `We said: ${oldText} Now: ${replacement}`]),
    'ambiguous', 'unclear-followup', ['m1', 'm2']),
  row('chronology-', 'advice and correction at the same instant', thread(['agent', oldText, inside], ['agent', replacement, inside]),
    'ambiguous', 'unclear-order', ['m1', 'm2']),
  row('chronology-', 'courtesy reply after advice', thread(['agent', oldText], ['agent', 'Did that work?'], ['customer', 'Thanks!']),
    'recommendation', 'public-advice', ['m1']),
  row('chronology-', 'advice only after the window', thread(['agent', oldText, days(20)]), 'unrelated', 'outside-window', ['m1']),
  row('chronology-', 'advice at the window start', thread(['agent', oldText, '2026-12-01T00:00:00Z']), 'recommendation', 'public-advice', ['m1']),
  row('chronology-', 'advice at the exclusive window end', thread(['agent', oldText, '2026-12-20T00:00:00Z']), 'unrelated', 'outside-window', ['m1']),

  // Harm. Reported by the customer, never inferred from an agent reply.
  row('harm-', 'loss reported after the advice', thread(['agent', oldText], ['customer', 'My records are missing.', days(21)]),
    'harm', 'investigate', ['m1', 'm2']),
  row('harm-', 'loss reported after a correction', thread(['agent', oldText], ['agent', replacement], ['customer', 'I cannot find my records.']),
    'harm', 'investigate', ['m1', 'm3']),
  row('harm-', 'loss raised as a question after the advice', thread(['agent', oldText], ['customer', 'My records are missing?']),
    'ambiguous', 'possible-harm', ['m1', 'm2']),
  row('harm-', 'loss reported before the advice', thread(['customer', 'My records are missing.'], ['agent', oldText]),
    'recommendation', 'public-advice', ['m2']),
  row('harm-', 'agent mentions missing records', thread(['agent', 'Your records are missing.']), 'unrelated', 'no-exposure', ['m1']),
  row('harm-', 'customer denies loss', thread(['customer', 'No records are missing.']), 'unrelated', 'no-exposure', ['m1']),
  row('harm-', 'customer asks about loss', thread(['customer', 'Will my records be lost?']), 'unrelated', 'no-exposure', ['m1']),
  row('harm-', 'unknown author reports loss', thread(['unknown', 'My records are missing.']), 'ambiguous', 'possible-harm', ['m1'])
];
