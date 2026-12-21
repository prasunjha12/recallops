import { correctionText } from '../../contracts/model.mjs';

// Deterministic English rules for one message. No thread, author or time knowledge here.
// When a rule cannot tell, it reports `unclear` or `possible` so that a person decides.

/** @typedef {{word:string, sentence:number, clause:number}} Token */
/** @typedef {{tokens:Token[], questions:Set<number>}} Parsed */
/** @typedef {'old'|'variant'|'replacement'} Origin */
/** @typedef {{origin:Origin|'action', start:number, end:number}} Span */
/** @typedef {'affirmed'|'negated'|'question'|'unclear'} Polarity */
/**
 * advice: the withdrawn text and nothing else. variant: a listed paraphrase and nothing else.
 * context: known text inside a longer message. possible: similar unlisted wording.
 * unclear: conflicting or conditional signals. asked: known text or action phrased as a question.
 * mention: names the subject without a recognized meaning.
 * @typedef {'advice'|'variant'|'context'|'possible'|'unclear'|'asked'|'negated'|'correction'|
 *   'partial-correction'|'retraction'|'mention'|'none'} Meaning
 */
/** @typedef {{phrases:{origin:Origin, words:string[]}[], actions:string[][], restore:string|undefined,
 *   objects:Set<string>, withdrawn:Set<string>, distinct:boolean}} Lexicon */

const set = (/** @type {string} */ words) => new Set(words.split(' '));
const courtesy = set('hi hello hey there team everyone please kindly thanks thank you regards');
const stop = set(`a an and any are as at be by do does each every for from have i if in is it its me my not
  of on or our should so some that the then there this to until up we when while with you your`.replace(/\s+/g, ' '));
const negators = set('not never no avoid without nobody neither nor insteadof ratherthan nolonger');
// Words allowed between a negator and the action it governs, as in "not recommend that you disable".
const governed = set('to ever need have recommend advise suggest want you that be');
const conditions = set('if unless until when while once before after except otherwise');
const revoked = set(`ignore disregard retract retracted withdraw withdrawn wrong incorrect outdated obsolete
  mistake mistaken scrap scratch undo revert reverse bad`.replace(/\s+/g, ' '));
// Too common to identify a subject alone, as in "this is an automatic reply".
const generic = set('automatic auto manual manually');
const particles = set('off on out down');
// One family of switch-off verbs. Used only when the withdrawn instruction starts with one of them.
const switchOff = ['disable', 'deactivate', 'turn off', 'switch off', 'shut off', 'stop', 'pause'].map(s => s.split(' '));
// Quoted text may be someone else's words, so a person confirms it.
const quoted = /["\u201c\u201d\u00ab\u00bb]|^\s*>/mu;
const agreement = set('yes yeah yep yup correct right sure ok okay absolutely definitely certainly');
const dataWord = /^(?:records?|data|tickets?|entry|entries|files?|history|orders?|items?|contacts?)$/;
const lossWords = set('missing lost gone deleted disappeared vanished corrupted corrupt wiped erased');

/** @param {string} word Strip common inflections so disable, disabled and disabling compare equal. */
export function stem(word) {
  return word.length > 4 ? word.replace(/(?:ing|ed|es|s|e)$/, '') : word;
}

/** @param {string} text @returns {Parsed} */
export function parse(text) {
  const clean = text.normalize('NFKC').replace(/\p{Cf}/gu, '')
    // A line break before a lowercase word is wrapping, not a new sentence.
    .replace(/\s*[\n\r]\s*(?=\p{Ll})/gu, ' ')
    .replace(/[\u2018\u2019\u02bc`]/g, "'").toLowerCase()
    .replace(/\bcan(?:'t|not|t)\b/g, 'can not').replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not').replace(/\b(do|does|did|should)nt\b/g, '$1 not')
    .replace(/\binstead of\b/g, 'insteadof').replace(/\brather than\b/g, 'ratherthan')
    .replace(/\bno longer\b/g, 'nolonger').replace(/'\p{L}+/gu, '');
  /** @type {Token[]} */
  const tokens = [];
  /** @type {Set<number>} */
  const questions = new Set();
  let sentence = 0;
  let clause = 0;
  for (const [part] of clean.matchAll(/[\p{L}\p{N}]+|[.!?]+(?=[\s"')\]]|$)|[\n\r]+|[,;:()\u2013\u2014]/gu)) {
    if (/^[\p{L}\p{N}]/u.test(part)) tokens.push({ word: part, sentence, clause });
    else {
      if (part.includes('?')) questions.add(sentence);
      if (/^[.!?\n\r]/.test(part)) sentence++;
      clause++;
    }
  }
  for (let i = 0; i < tokens.length; i++) {
    if (i && tokens[i - 1].sentence === tokens[i].sentence) continue;
    const [first, second = '', third = ''] = tokens.slice(i, i + 3).map(token => token.word);
    const subject = /^(?:i|we|you|it|they|the|my|this|that)$/;
    // "Should you need to" is a condition, and "Do not" is an instruction.
    if ((/^(?:can|could|do|does|did|is|are|will|would|may|shall)$/.test(first) && subject.test(second)) ||
        (first === 'should' && subject.test(second) && second !== 'you') ||
        (/^(?:how|what|why)$/.test(first) && /^(?:is|are|do|does|did|can|should|would)$/.test(second) && third)) {
      questions.add(tokens[i].sentence);
    }
  }
  return { tokens, questions };
}

/** @param {string} text */
const words = text => parse(text).tokens.map(token => token.word);
/** @param {string[]} list */
const content = list => list.filter(word => !stop.has(word) && !negators.has(word)).map(stem);

/** @param {string[]} phrase @param {Set<string>} objects @returns {string[]|undefined} */
function leadingAction([first, second], objects) {
  if (!first || stop.has(first) || negators.has(first) || objects.has(stem(first))) return undefined;
  return second && particles.has(second) ? [first, second] : [first];
}

/** @param {import('../../contracts/model.mjs').Source} source @returns {Lexicon} */
export function lexicon(source) {
  const old = words(source.oldText);
  const replacement = words(source.replacement);
  const variants = source.variants.map(words);
  const kept = new Set(content(replacement));
  const advised = [old, ...variants].flatMap(content);
  const shared = advised.filter(word => kept.has(word));
  const specific = (shared.length ? shared : advised).filter(word => !generic.has(word));
  const objects = new Set(specific.length ? specific : advised);
  const actions = [old, ...variants].map(phrase => leadingAction(phrase, objects)).filter(action => action !== undefined);
  const known = new Set(switchOff.map(action => action.join(' ')));
  if (actions.some(action => known.has(action.join(' ')))) actions.push(...switchOff);
  /** @type {Lexicon['phrases']} */
  const phrases = [
    { origin: 'replacement', words: words(correctionText(source)) },
    { origin: 'replacement', words: replacement },
    { origin: 'old', words: old },
    ...variants.map(phrase => ({ origin: /** @type {const} */ ('variant'), words: phrase }))
  ];
  const key = replacement.join(' ');
  return {
    // Longest first, so text shared by two instructions belongs to the more specific one.
    phrases: phrases.filter(phrase => phrase.words.length).sort((a, b) => b.words.length - a.words.length),
    actions, restore: leadingAction(replacement, objects)?.[0],
    objects,
    withdrawn: new Set(advised.filter(word => !kept.has(word))),
    distinct: !!key && !!old.length && ![old, ...variants].some(phrase => phrase.join(' ') === key)
  };
}

/** @param {Parsed} parsed @param {Lexicon} lex @returns {Span[]} */
function spans({ tokens }, lex) {
  /** @type {Span[]} */
  const found = [];
  const free = (/** @type {number} */ start, /** @type {number} */ end) =>
    found.every(span => end <= span.start || start >= span.end);
  for (const { origin, words: phrase } of lex.phrases) {
    for (let start = 0; start + phrase.length <= tokens.length; start++) {
      if (phrase.every((word, i) => tokens[start + i].word === word) && free(start, start + phrase.length)) {
        found.push({ origin, start, end: start + phrase.length });
      }
    }
  }
  tokens.forEach(({ word, sentence }, start) => {
    if (!free(start, start + 1)) return;
    const matched = lex.actions.some(([verb, particle]) => stem(verb) === stem(word) && (!particle ||
      // Allow "turn auto-sync off" as well as "turn off auto-sync".
      tokens.slice(start + 1, start + 6).some(next => next.sentence === sentence && next.word === particle)));
    if (matched && tokens.some(other => other.sentence === sentence && lex.objects.has(stem(other.word)))) {
      found.push({ origin: 'action', start, end: start + 1 });
    }
  });
  return found.sort((a, b) => a.start - b.start);
}

/** @param {Token[]} tokens @param {number} start Is the word at start directly governed by a negator? */
function governedByNegator(tokens, start) {
  for (let i = start - 1; i >= 0 && tokens[i].clause === tokens[start].clause; i--) {
    if (negators.has(tokens[i].word)) return true;
    if (!governed.has(tokens[i].word)) return false;
  }
  return false;
}

/** @param {Parsed} parsed @param {Span} span @returns {Polarity} */
function polarity({ tokens, questions }, { start, end }) {
  const { sentence } = tokens[start];
  if (questions.has(sentence) || questions.has(tokens[end - 1].sentence)) return 'question';
  const around = tokens.filter((token, i) => (i < start || i >= end) &&
    (token.sentence === sentence || token.sentence === tokens[end - 1].sentence)).map(token => token.word);
  if (governedByNegator(tokens, start)) return around.some(word => conditions.has(word)) ? 'unclear' : 'negated';
  return around.some(word => negators.has(word) || revoked.has(word)) ? 'unclear' : 'affirmed';
}

/** @param {string} text @param {Lexicon} lex @returns {Meaning} */
export function meaning(text, lex) {
  const parsed = parse(text);
  const { tokens, questions } = parsed;
  const all = spans(parsed, lex).map(span => ({ ...span, polarity: polarity(parsed, span) }));
  const advised = all.filter(span => span.origin !== 'replacement');
  const known = advised.filter(span => span.origin !== 'action');
  const restored = all.filter(span => span.origin === 'replacement');
  const has = (/** @type {typeof all} */ list, /** @type {Polarity} */ kind) => list.some(span => span.polarity === kind);
  const negatedSentences = new Set(advised.filter(span => span.polarity === 'negated')
    .map(span => tokens[span.start].sentence));
  /** @param {typeof all} covered @param {Set<number>} [skip] Nothing but the given spans and courtesies. */
  const only = (covered, skip) => tokens.every((token, i) => courtesy.has(token.word) || skip?.has(token.sentence) ||
    covered.some(span => i >= span.start && i < span.end));
  const cue = tokens.some((token, i) => revoked.has(token.word) && !all.some(span => i >= span.start && i < span.end));

  if (has(advised, 'unclear')) return 'unclear';
  if (has(advised, 'affirmed')) {
    if (restored.length || has(advised, 'negated') || cue) return 'unclear';
    const affirmed = known.filter(span => span.polarity === 'affirmed');
    if (!affirmed.length) return 'possible';
    if (!only(affirmed) || quoted.test(text)) return 'context';
    return affirmed.some(span => span.origin === 'variant') ? 'variant' : 'advice';
  }
  if (has(advised, 'question')) return 'asked';
  if (has(restored, 'negated')) return 'possible';
  if (restored.length) return has(restored, 'affirmed') && !cue && only(restored, negatedSentences)
    ? 'correction' : 'partial-correction';
  if (lex.restore && tokens.some((token, i) => stem(token.word) === stem(lex.restore ?? '') &&
      governedByNegator(tokens, i) && tokens.some(other => other.sentence === token.sentence &&
        lex.objects.has(stem(other.word))))) return 'possible';
  if (advised.length) return 'negated';
  if (cue) return 'retraction';
  // Part of the withdrawn procedure without its opening action, as in "refresh manually every 24 hours".
  const overlap = new Set(tokens.filter(token => !questions.has(token.sentence))
    .map(token => stem(token.word)).filter(word => lex.withdrawn.has(word)));
  if (overlap.size >= 2) return 'possible';
  return tokens.some(token => !questions.has(token.sentence) && lex.objects.has(stem(token.word))) ? 'mention' : 'none';
}

/** @param {string} text @param {Lexicon} lex Is known advice still given anywhere, even beside its replacement? */
export function stillAdvises(text, lex) {
  const parsed = parse(text);
  return spans(parsed, lex).some(span => (span.origin === 'old' || span.origin === 'variant') &&
    polarity(parsed, span) === 'affirmed');
}

/** @param {string} text @param {Lexicon} lex Does any question in the message touch the subject? */
export function asksAbout(text, lex) {
  const { tokens, questions } = parse(text);
  return tokens.some(token => questions.has(token.sentence) &&
    (lex.objects.has(stem(token.word)) || lex.withdrawn.has(stem(token.word))));
}

/** @param {string} text @param {Lexicon} lex An agent question that may really be a request. */
export function requests(text, lex) {
  const { tokens } = parse(text);
  return meaning(text, lex) === 'asked' && (
    spans(parse(text), lex).some(span => span.origin === 'old' || span.origin === 'variant') ||
    tokens.some((token, i) => token.word === 'please' || token.word === 'try' ||
      (/^(?:can|could|would|will|why)$/.test(token.word) && /^(?:you|not)$/.test(tokens[i + 1]?.word ?? ''))));
}

/** @param {string} text Does the message open by agreeing with the previous one? */
export function agrees(text) {
  const [first = '', second = '', third = ''] = words(text);
  return agreement.has(first) || (first === 'go' && second === 'ahead') ||
    (first === 'that' && (agreement.has(second) || agreement.has(third)));
}

/** @param {string} text Lost or missing data: a direct statement, a question or hypothesis, or neither.
 * A denial such as "no records are missing" is neither. @returns {'reported'|'raised'|'none'} */
export function loss(text) {
  const { tokens, questions } = parse(text);
  const found = [...new Set(tokens.map(token => token.sentence))].map(sentence => {
    const line = tokens.filter(token => token.sentence === sentence).map(token => token.word);
    const denied = line.some(word => negators.has(word));
    const unseen = / not (?:find|see|locate|access) /.test(` ${line.join(' ')} `);
    if (!line.some(word => dataWord.test(word)) || !(unseen || (!denied && line.some(word => lossWords.has(word))))) return 'none';
    return questions.has(sentence) || line.some(word => word === 'if' || word === 'unless') ? 'raised' : 'reported';
  });
  return found.find(signal => signal === 'reported') ?? found.find(signal => signal === 'raised') ?? 'none';
}
