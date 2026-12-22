import React, { useId } from 'react';
import { Box, Heading, Inline, Label, Lozenge, Stack, Text, TextArea, Textfield } from '@forge/react';
import { needsVersion } from './selection.mjs';

/** @typedef {import('../../../contracts/model.mjs').Source} Source */
/** @typedef {import('../../../contracts/model.mjs').Scope} Scope */
/** @typedef {keyof typeof import('./selection.mjs').blank} FieldName */

/**
 * @param {{name:FieldName, label:string, hint?:string, type?:'date'|'text'|'multiline',
 * value:string, disabled:boolean, change:(name:FieldName, value:string)=>void}} props
 */
export function Field({ name, label, hint, type = 'text', value, disabled, change }) {
  const id = useId();
  // The native Label uses labelFor. The preview's HTML label takes htmlFor.
  const association = { labelFor: id, htmlFor: id };
  // Forge renders the input outside this app and sends edits back asynchronously. A controlled
  // value can arrive late and erase newer characters, so the input keeps its own text.
  /** @satisfies {import('@forge/react').TextfieldProps} */
  const control = { id, name, defaultValue: value, placeholder: hint, isDisabled: disabled,
    onChange: event => change(name, event.target.value) };
  return <Box>
    <Label {...association}>{label}</Label>
    <Stack>
      {type === 'multiline'
        ? <TextArea {...control} minimumRows={2} />
        : <Textfield {...control} type={type} />}
    </Stack>
  </Box>;
}

/** @param {{source:Source}} props */
export function Comparison({ source }) {
  const page = source.mode === 'page';
  return <Stack space="space.100" testId="setup-comparison">
    <Inline space="space.100" shouldWrap>
      <Lozenge appearance="information">{page ? 'Page ' + source.pageId : 'Manual source'}</Lozenge>
      {!needsVersion(source) && <Text>Affected version {source.affectedVersion}</Text>}
    </Inline>
    <Box backgroundColor="color.background.danger" padding="space.150">
      <Heading as="h3" size="small">{page ? 'Withdrawn · v' + source.oldVersion : 'Withdrawn advice'}</Heading>
      <Text>{source.oldText}</Text>
    </Box>
    <Box backgroundColor="color.background.success" padding="space.150">
      <Heading as="h3" size="small">{page ? 'Replacement · v' + source.currentVersion : 'Replacement'}</Heading>
      <Text>{source.replacement}</Text>
    </Box>
  </Stack>;
}

/** @param {{scope:Scope, manual:boolean}} props */
export function Targets({ scope, manual }) {
  const { requestKeys, pageIds, projectKey, spaceId } = scope;
  return <Box backgroundColor="color.background.neutral" padding="space.150" testId="setup-targets">
    <Heading as="h3" size="small">Scan scope</Heading>
    <Box><Text>Requests{projectKey && ' in ' + projectKey} · {requestKeys.join(', ') || 'None selected'}</Text></Box>
    <Box><Text>{manual ? 'Jira only. No Confluence pages or spaces will be scanned.' :
      'Copy pages' + (spaceId ? ' in ' + spaceId : '') + ' · ' + (pageIds.join(', ') || 'None selected') +
      '. No space-wide scan.'}</Text></Box>
  </Box>;
}
