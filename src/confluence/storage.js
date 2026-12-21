// Read a small, explicit subset of Confluence storage XHTML. An unknown node
// could contain advice we cannot see, so never return just the readable half.
const blocks = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote']);
const inline = new Set(['strong', 'em', 'b', 'i', 'u', 'code', 'a']);
const entities = new Map([
  ['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"], ['nbsp', ' ']
]);

/** @param {string} name */
function entity(name) {
  if (!name.startsWith('#')) return entities.get(name);
  const code = name.startsWith('#x') ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return;
  return String.fromCodePoint(code);
}

/**
 * Preserve block breaks for comparing selected instructions. Inline formatting
 * does not insert spaces within a word. Link attributes never become evidence.
 * @param {string} value
 * @returns {string | null}
 */
export function storageText(value) {
  const token = /([^<&]+)|&([a-z]+|#[0-9]{1,7}|#x[0-9a-fA-F]{1,6});|<(\/?)([a-z][a-z0-9]*)((?:\s+(?:data-local-id|local-id|href|title)="[^"<]*")*)\s*(\/?)>/y;
  const stack = [];
  const parts = [];
  while (token.lastIndex < value.length) {
    const match = token.exec(value);
    if (!match) return null;
    const [, plain, name, closing, tag, attributes, selfClosing] = match;
    if (plain) {
      parts.push(plain.replace(/\s+/gu, ' '));
    } else if (name) {
      const decoded = entity(name);
      if (!decoded) return null;
      parts.push(/\s/u.test(decoded) ? ' ' : decoded);
    } else if (tag === 'br' && !closing) {
      // A soft break inside a sentence must not separate a negation from its verb.
      parts.push(' ');
    } else {
      if (!blocks.has(tag) && !inline.has(tag)) return null;
      if (closing) {
        if (attributes || selfClosing || stack.pop() !== tag) return null;
      } else if (!selfClosing) {
        stack.push(tag);
      }
      if (blocks.has(tag)) parts.push('\n');
    }
  }
  const raw = parts.join('');
  if (stack.length || /[\p{Cf}\p{Cs}\u0000-\u0009\u000b-\u001f\u007f]/u.test(raw)) return null;
  return raw.normalize('NFC').split('\n').map(line => line.trim().replace(/ +/g, ' '))
    .filter(Boolean).join('\n') || null;
}
