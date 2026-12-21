import { inputs } from '../../../contracts/client.mjs';
import { isScope } from '../../../contracts/model.mjs';

/** @typedef {import('../../../contracts/model.mjs').Source} Source */
/** @typedef {import('../../../contracts/model.mjs').Scope} Scope */

export const blank = {
  pageId: '', oldVersion: '', oldText: '', replacement: '', affectedVersion: '',
  projectKey: '', requestKeys: '', spaceId: '', pageIds: '', from: '', to: ''
};

/** @param {string} value */
const ids = value => value.split(/[,\s]+/).filter(Boolean);

/** @param {typeof blank} fields @param {boolean} manual @returns {Scope} */
export function scopeFor(fields, manual) {
  const spaceId = fields.spaceId.trim();
  return {
    projectKey: fields.projectKey.trim(), requestKeys: ids(fields.requestKeys),
    ...(!manual && spaceId ? { spaceId } : {}),
    pageIds: manual ? [] : ids(fields.pageIds),
    from: fields.from + 'T00:00:00Z', to: fields.to + 'T00:00:00Z'
  };
}

/** @param {typeof blank} fields */
export function pageFor(fields) {
  const old = fields.oldVersion.trim();
  return { pageId: fields.pageId.trim(), oldVersion: /^\d+$/.test(old) ? Number(old) : 0 };
}

/**
 * @param {typeof blank} fields
 * @param {boolean} manual
 * @param {Source | null} pin
 * @param {string} clientId
 * @returns {{input:import('../../../contracts/client.mjs').Input<'start'>} | {error:string}}
 */
export function prepareStart(fields, manual, pin, clientId) {
  const scope = scopeFor(fields, manual);
  const { requestKeys, pageIds } = scope;
  if (!fields.from || !fields.to || fields.from >= fields.to) {
    return { error: 'Choose a start date before the end date. The end date is excluded.' };
  }
  if (!scope.projectKey) return { error: 'Enter the Jira project key.' };
  if (!requestKeys.length && !pageIds.length) {
    return { error: manual ? 'Enter at least one request key.' : 'Enter a request key or a copy page ID.' };
  }
  if (requestKeys.length > 10 || pageIds.length > 5) {
    return { error: 'Choose at most 10 requests and 5 copy pages.' };
  }
  if (new Set(requestKeys).size !== requestKeys.length || new Set(pageIds).size !== pageIds.length) {
    return { error: 'Remove repeated request keys or copy page IDs.' };
  }
  if (!isScope(scope)) return { error: 'Check the project, targets and UTC dates.' };

  /** @type {Source | null} */
  const source = manual ? {
    mode: 'manual', oldText: fields.oldText.trim(), replacement: fields.replacement.trim(),
    affectedVersion: fields.affectedVersion.trim(), variants: []
  } : pin;
  if (manual) {
    if (!source?.oldText || !source.replacement || !source.affectedVersion) {
      return { error: 'Enter the withdrawn advice, replacement and affected version.' };
    }
    if (source.oldText === source.replacement) return { error: 'The replacement must differ from the withdrawn advice.' };
  } else {
    const page = pageFor(fields);
    if (source?.mode !== 'page' || source.pageId !== page.pageId || source.oldVersion !== page.oldVersion) {
      return { error: 'Compare the selected page versions before starting.' };
    }
    if (pageIds.includes(source.pageId)) return { error: 'Remove the source page from the list of copies.' };
  }

  const input = { clientId, source, scope };
  return inputs.start(input) ? { input } : { error: 'Check the source and scan scope before starting.' };
}
