import { build } from 'esbuild';
import { isBuiltin } from 'node:module';
import { readFileSync } from 'node:fs';

const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
const contract = /^contracts\/(client|model|ports|schema|ui)\.mjs$/;
const development = /(?:^|[./_-])(?:mocks?|fakes?|fixtures?|examples?|probes?|preview|tests?|spec)(?:[./_-]|$)/i;

// Inspect resolved inputs, including tree-shaken modules, before writing either entry.
/** @param {import('esbuild').Metafile} graph */
export function checkGraph(graph) {
  for (const [path, input] of Object.entries(graph.inputs)) {
    const local = path.startsWith('src/') || contract.test(path);
    const normalized = path.replace(/([a-z])([A-Z])/g, '$1-$2');
    if (!local || development.test(normalized)) {
      throw new Error('Forbidden production input: ' + path);
    }
    for (const dep of input.imports) {
      if (dep.external && !isBuiltin(dep.path) && !Object.hasOwn(dependencies, dep.path)) {
        throw new Error('Undeclared production dependency: ' + dep.path);
      }
    }
  }
}

/**
 * Compile local modules and leave npm dependencies to the native Forge packager.
 * @param {string} entry
 * @param {'browser' | 'node'} platform
 */
export async function compile(entry, platform) {
  const result = await build({
    entryPoints: [entry], platform, format: platform === 'node' ? 'cjs' : 'esm',
    bundle: true, packages: 'external', write: false, metafile: true,
    logOverride: { 'unsupported-dynamic-import': 'error', 'unsupported-require-call': 'error' }
  });
  checkGraph(result.metafile);
  const code = result.outputFiles[0].text;
  if (/createFakes|createStub|mockClient|probeControls|preview-scenario|PRIVATE-CANARY|calls-writer-publicreply|import\.meta\.glob/.test(code)) {
    throw new Error('Preview code in production output');
  }
  return code;
}
