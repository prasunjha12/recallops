// Small, dependency-free predicates. Infer the public JSDoc types from the
// same definitions used on the wire so the two cannot drift independently.
/** @template T @typedef {(value: unknown) => value is T} Guard */
/** @template G @typedef {G extends Guard<infer T> ? T : never} Infer */
/** @typedef {Record<string, Guard<unknown>>} Fields */

/** @param {unknown} value @returns {value is Record<string, unknown>} */
export function record(value) {
  if (!value || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * @template {Fields} R, O
 * @typedef {{ [K in keyof R]: Infer<R[K]> } & { [K in keyof O]?: Infer<O[K]> }} Shape
 */

/**
 * Strict JSON objects. Optional keys must be omitted when absent.
 * @template {Fields} R
 * @template {Fields} [O={}]
 * @param {R} required
 * @param {O} [optional]
 * @returns {Guard<Shape<R,O>>}
 */
export function shape(required, optional) {
  const fields = { ...required, ...optional };
  const keys = Object.keys(required);
  return /** @type {Guard<Shape<R,O>>} */ ((value) =>
    record(value) && keys.every(key => Object.hasOwn(value, key)) &&
    Reflect.ownKeys(value).every(key =>
      typeof key === 'string' && Object.hasOwn(fields, key) && fields[key](value[key])));
}

/**
 * @template T
 * @param {Guard<T>} guard
 * @param {(value: T) => boolean} check
 * @returns {Guard<T>}
 */
export function where(guard, check) {
  return /** @type {Guard<T>} */ (value => guard(value) && check(value));
}

/**
 * @template {string | boolean | null} T
 * @param {T[]} options
 * @returns {Guard<T>}
 */
export function oneOf(...options) {
  return /** @type {Guard<T>} */ (value => options.some(option => value === option));
}

/**
 * @template {Guard<unknown>[]} G
 * @param {G} alternatives
 * @returns {Guard<Infer<G[number]>>}
 */
export function union(...alternatives) {
  return /** @type {Guard<Infer<G[number]>>} */ (value => alternatives.some(test => test(value)));
}

/**
 * @template T
 * @param {Guard<T>} item
 * @returns {Guard<T[]>}
 */
export function list(item) {
  return /** @type {Guard<T[]>} */ (value => {
    if (!Array.isArray(value)) return false;
    for (const entry of value) if (!item(entry)) return false;
    return true;
  });
}

/** @param {unknown} value @returns {value is string} */
export function text(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/** @param {unknown} value @returns {value is number} */
export function count(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export const positive = where(count, n => n > 0);
export const utc = where(text, value => {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 19) === value.slice(0, 19);
});
