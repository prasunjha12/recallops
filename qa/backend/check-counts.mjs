import { readFileSync } from 'node:fs';
import { checkReplay } from './counts.mjs';

// Read sanitized observations from stdin only. Parser messages may contain input fragments.
try {
  const result = checkReplay(JSON.parse(readFileSync(0, 'utf8')));
  console.log(JSON.stringify(result));
  if (!result.ok) process.exitCode = 1;
} catch {
  console.log(JSON.stringify({ ok: false, reason: 'INVALID_INPUT' }));
  process.exitCode = 1;
}
