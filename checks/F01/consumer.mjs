// Optional checkJs smoke test for downstream imports. This file has no runtime side effects.
import { examples } from '../../contracts/examples.mjs';

/**
 * @param {import('../../contracts/client.mjs').Client} client
 * @param {import('../../contracts/ports.mjs').Factories} factories
 * @param {import('../../contracts/ports.mjs').Args<'Matcher.classify'>} sample
 * @param {import('../../contracts/ui.mjs').ViewProps} props
 */
export async function consumer(client, factories, sample, props) {
  const result = await client.start(examples.start);
  if (result.ok) props.onChange(result.data);
  const classification = factories.classify(sample);
  if (classification.ok) classification.data.evidenceIds.map(id => id.trim());
  // @ts-expect-error Only the server establishes identity.
  await client.approve({ ...examples.approve, actor: 'ignored' });
  // @ts-expect-error A draft ID is required.
  await client.approve(examples.close);
  // @ts-expect-error A classifier cannot return a delivery error.
  if (!classification.ok && classification.error.code === 'UNCERTAIN') return;
  // @ts-expect-error Navigation is limited to known routes.
  props.navigate('/unknown');
}
