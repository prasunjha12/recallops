import assert from 'node:assert/strict';
import { correctionText } from '../../contracts/model.mjs';
import { source } from '../../fixtures/v1.mjs';

// Read the actual handout, checklist and script. A separate copy of the
// timing or checklist could pass even after someone edited the recording plan.
const required = [
  ['Site admin', 'Private', 'Support agent', 'Test requester', 'Restricted user', 'Page editor'],
  ['Forge installation link', 'Connected apps', 'Confluence', 'Jira → Apps → recallOps', 'version mismatch'],
  ['Disposable twins', 'Baseline', 'UTC', 'public reply counts', source().oldText, source().replacement],
  ['10 requests', '5 copies', 'restricted profile', 'Assign D', 'internal note'],
  ['Approved delivery', 'Open-only delivery', 'Manual delivery', 'stale approval',
    correctionText(source()), 'public comment ID', 'Rescan a second time'],
  ['Expect refusal', 'both D versions', 'complete coverage', 'read-only', 'manual source'],
  ['Access denied', 'Throttled', 'Never retry', 'Reconcile', 'Stop the demonstration'],
  ['aliases', 'remove test access', 'uninstall', 'twins']
];

const claims = ['ACCESS', 'SOURCE', 'SCOPE', 'REVIEW', 'DENIAL', 'COPY',
  'DELIVERY', 'RESCAN', 'VERIFY', 'CLOSE', 'RECOVERY', 'CLEANUP'];
const references = [
  'https://codegeist2026.devpost.com/rules',
  'https://developer.atlassian.com/platform/forge/distribute-your-apps/'
];

/** The install and video links belong to R01 and R03. This draft permits
 * only the two exact public references. Never fetch a candidate destination. */
export function destinations(markdown) {
  const clean = markdown.normalize('NFKC').replace(/\]\(([^)]+)\)/g, (_, target) => {
    assert.ok(references.includes(target), 'Unapproved link destination');
    return ']';
  });
  assert.doesNotMatch(clean, /:\/\/|\/\/|\b(?:mailto|file|data|javascript):|\b(?:localhost|www\.)|\b(?:\d{1,3}\.){3}\d{1,3}\b|\b[\w-]+\.(?:com|net|org|local|internal|io|dev|app|cloud)\b|\S+@\S+|<\/?[a-z]|^\s*\[[^\]]+\]:/imu,
    'Private or unreviewed destination in draft');
}

function table(markdown, heading, columns) {
  const lines = markdown.split('\n');
  const start = lines.findIndex(line => line.startsWith('| ' + heading + ' |'));
  assert.ok(start >= 0 && lines[start + 1].startsWith('| ---'), 'Missing table ' + heading);
  const rows = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith('|')) break;
    const cells = line.split('|').slice(1, -1).map(value => value.trim());
    assert.ok(cells.length === columns && cells.every(Boolean), 'Incomplete row in ' + heading);
    rows.push(cells);
  }
  return rows;
}

function seconds(value) {
  assert.match(value, /^\d\d:[0-5]\d$/, 'Invalid timecode');
  const [minutes, seconds] = value.split(':').map(Number);
  return 60 * minutes + seconds;
}

export function validate({ guide, checklist, shots, draft }) {
  for (const file of [guide, checklist, shots, draft]) destinations(file);
  const steps = guide.split(/^## /m).slice(1);
  assert.equal(steps.length, required.length, 'Missing setup or replay step');
  required.forEach((terms, i) => {
    assert.ok(steps[i].startsWith((i + 1) + '. '), 'Wrong step order');
    for (const term of terms) {
      assert.ok(steps[i].toLowerCase().includes(term.toLowerCase()), 'Missing guide instruction ' + term);
    }
  });
  const aliases = table(guide, 'Alias', 2);
  assert.deepEqual(aliases.map(([alias]) => alias), ['S', 'D', 'A', 'B', 'J']);
  const counts = table(guide, 'Checkpoint', 4);
  assert.deepEqual(counts.map(row => row.slice(1, 3)), [['0', '0'], ['+1', '0'], ['+1', '0'], ['+1', '0']]);
  const proof = table(checklist, 'Code', 5);
  assert.deepEqual(proof.map(([code]) => code), claims, 'Missing proof row');
  for (const [code, steps, claim, evidence, release] of proof) {
    assert.match(steps, /^[1-8](,[1-8])*$/);
    assert.ok(claim.length > 12 && evidence.length > 12 && release.length > 25, 'Incomplete proof ' + code);
    assert.match(release, code === 'CLEANUP' ? /R02/ : /P05/);
  }
  for (const term of ['Apps for Business Teams', 'Atlassian Forge', 'public YouTube', 'signed out',
    'installation link', 'English judge guide', 'authorized representative', 'synthetic rehearsal']) {
    assert.ok(draft.includes(term), 'Missing entry requirement ' + term);
  }
  assert.match(shots, /One continuous take/);
  assert.match(shots, /destination is public YouTube/);
  const plan = table(shots, 'Start', 5);
  let duration = 0;
  const covered = new Set();
  for (const [start, end, code, show, say] of plan) {
    assert.equal(seconds(start), duration, 'Gap or overlap');
    const length = seconds(end) - duration;
    assert.ok(length > 0, 'Nonpositive shot');
    assert.ok(claims.includes(code) && !covered.has(code), 'Missing or duplicate proof code');
    covered.add(code);
    assert.ok(show.length > 12 && say.split(/\s+/).length <= 2.5 * length, 'Insufficient time for narration');
    duration += length;
  }
  assert.deepEqual(covered, new Set(claims.slice(0, 10)), 'Incomplete demo');
  assert.ok(duration >= 225 && duration <= 255, 'Duration outside 225–255 seconds');
  return { steps: steps.length, claims: proof.length, shots: plan.length, duration };
}
