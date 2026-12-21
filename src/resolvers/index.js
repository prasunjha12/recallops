import Resolver from '@forge/resolver';
import { fail } from './handlers.js';

export { createAuth } from './auth.js';
export { createHandlers } from './handlers.js';

const resolver = new Resolver();
resolver.define('getText', () => 'Hello, world!');
const resolveGreeting = resolver.getDefinitions();

// P05 will bind the v1 methods and the trusted Forge context. Until then the
// native global page has one supported action.
/** @type {typeof resolveGreeting} */
export const handler = (event, backendContext) =>
  event?.call?.functionKey === 'getText'
    ? resolveGreeting(event, backendContext)
    : Promise.resolve(fail('INVALID'));
