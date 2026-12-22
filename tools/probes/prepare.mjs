import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('../../', import.meta.url);
const sources = new URL('./', import.meta.url);
const versions = { api: '8.6.1', kvs: '2.1.5' };

const wikiApp = `app:
  compatibility:
    jira:
      required: true
    confluence:
      required: false`;
const baseScopes = ['read:servicedesk-request', 'read:jira-work'];
const permissionBlock = scopes => '\npermissions:\n  scopes:\n' + scopes.map(scope => '    - ' + scope).join('\n');
const reviewedPermissions = permissionBlock([
  ...baseScopes, 'read:jira-user', 'read:page:confluence', 'storage:app', 'write:servicedesk-request'
]);

// Strip only the reviewed P05 profile. Never inherit product access or scopes
// from the application. Changed permissions still require a fresh review.
export function reviewedShell(source) {
  let manifest = source.replaceAll('\r\n', '\n').trimEnd();
  if (manifest.endsWith(reviewedPermissions) && manifest.includes('\n' + wikiApp + '\n')) {
    manifest = manifest.slice(0, -reviewedPermissions.length).replace('\n' + wikiApp + '\n', '\napp:\n');
  }
  if (/^\s*(?:permissions|compatibility|licensing)\s*:/m.test(manifest) ||
      !manifest.includes('handler: index.handler') ||
      !manifest.includes('path: src/frontend/index.jsx') ||
      !manifest.includes('render: native') || !manifest.includes('name: nodejs26.x')) {
    throw new Error('P01 overlay expects the accepted shell manifest. Review manifest changes before preparing a probe.');
  }
  return manifest;
}

export async function prepare(args = []) {
  const valid = ['--wiki', '--storage', '--delivery'];
  if (args.some(flag => !valid.includes(flag)) || new Set(args).size !== args.length) {
    throw new Error('Usage: node tools/probes/prepare.mjs [--wiki] [--storage] [--delivery]');
  }
  const wiki = args.includes('--wiki');
  const delivery = args.includes('--delivery');
  const storage = args.includes('--storage') || delivery;
  let manifest = reviewedShell(await readFile(new URL('manifest.yml', root), 'utf8'));
  if (wiki) manifest = manifest.replace(/^app:$/m, wikiApp);
  const scopes = [...baseScopes];
  if (wiki) scopes.push('read:page:confluence');
  if (storage) scopes.push('storage:app');
  if (delivery) scopes.push('write:servicedesk-request');
  manifest += permissionBlock(scopes) + '\n';

  const dir = await mkdtemp(join(tmpdir(), 'recallops-p01-development-'));
  try {
    await mkdir(join(dir, 'src/frontend'), { recursive: true });
    const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
    delete pkg.scripts;
    const sdkPackages = ['@forge/api@' + versions.api];
    if (storage) sdkPackages.push('@forge/kvs@' + versions.kvs);
    await Promise.all([
      writeFile(join(dir, 'manifest.yml'), manifest),
      writeFile(join(dir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n'),
      copyFile(new URL('package-lock.json', root), join(dir, 'package-lock.json')),
      copyFile(new URL('message.mjs', sources), join(dir, 'src/message.mjs')),
      copyFile(new URL('core.mjs', sources), join(dir, 'src/core.mjs')),
      ...(storage ? [copyFile(new URL('storage.mjs', sources), join(dir, 'src/storage.mjs'))] : []),
      copyFile(new URL('resolver.js', sources), join(dir, 'src/index.js')),
      copyFile(new URL('screen.jsx', sources), join(dir, 'src/frontend/index.jsx')),
      writeFile(join(dir, 'src/capabilities.mjs'), capabilitySource({ wiki, storage, delivery })),
      writeFile(join(dir, 'DEVELOPMENT_ONLY'), 'P01 probe package. Use only the authorized Forge development environment.\n')
    ]);
    return { dir, scopes, sdkPackages };
  } catch (error) {
    await rm(dir, { force: true, recursive: true });
    throw error;
  }
}

function capabilitySource({ wiki, storage, delivery }) {
  const base = [
    "import api, { route } from '@forge/api';",
    storage ? "import { kvs } from '@forge/kvs';\nimport { createOnly } from './storage.mjs';" : '',
    "const headers = { Accept: 'application/json' };",
    'export const wiki = ' + (wiki ? `{
  page(id, version) {
    const query = new URLSearchParams({ 'body-format': 'storage' });
    if (version !== undefined) query.set('version', String(version));
    return api.asUser().requestConfluence(route\`/wiki/api/v2/pages/\${id}?\${query}\`, { headers });
  }
};` : 'null;'),
    'export const claimStore = ' + (storage ? 'createOnly(kvs);' : 'null;'),
    'export const participants = ' + (delivery ? `key =>
  api.asUser().requestJira(route\`/rest/servicedeskapi/request/\${key}/participant?start=0&limit=1\`, { headers });` : 'null;'),
    'export const post = ' + (delivery ? `(key, body) =>
  api.asUser().requestJira(route\`/rest/servicedeskapi/request/\${key}/comment\`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ body, public: true })
  });` : 'null;')
  ];
  return base.filter(Boolean).join('\n') + '\n';
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const { dir, scopes, sdkPackages } = await prepare(process.argv.slice(2));
    console.log(dir);
    console.log('Scopes:', scopes.join(', '));
    console.log('From the generated development directory, run npm install --save-exact ' + sdkPackages.join(' '));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
