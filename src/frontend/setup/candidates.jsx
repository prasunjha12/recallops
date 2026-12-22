import React, { useState } from 'react';
import { Button, Heading, Inline, SectionMessage, Stack, Text } from '@forge/react';

/** @import { Candidates } from '../../discovery/selection.js' */
/** @import { Scope } from '../../../contracts/model.mjs' */

/** @param {Candidates} result */
export function gaps({ requests, pages }) {
  return [
    requests === 'limit' ? 'Reached the 10-request limit.' : requests === 'partial' ? 'Some Jira results could not be checked.' : '',
    pages === 'limit' ? 'Reached the 5-copy limit.' : pages === 'partial' ? 'Some Confluence results could not be checked.' : ''
  ].filter(Boolean).join(' ');
}

/** @param {{message:string}} props */
export function DiscoveryWarning({ message }) {
  return message ? <SectionMessage appearance="warning" title="Discovery incomplete">
    <Text>{message} Scan coverage applies only to the selected IDs. Narrow the search or check other targets separately.</Text>
  </SectionMessage> : null;
}

/** @param {{result:Candidates, apply:(scope:Scope)=>void, cancel:()=>void}} props */
export function CandidateReview({ result, apply, cancel }) {
  const { scope } = result;
  const [removed, setRemoved] = useState(/** @type {string[]} */ ([]));
  /** @param {string} id */
  const selected = id => !removed.includes(id);
  /** @param {string} id */
  function toggle(id) {
    setRemoved(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]);
  }
  /** @param {string[]} ids @param {string} label */
  const choices = (ids, label) => <Inline space="space.100" shouldWrap>
    {ids.map(id => <Button key={id} isSelected={selected(id)} onClick={() => toggle(id)}>
      {(selected(id) ? 'Remove ' : 'Add ') + label + ' ' + id}
    </Button>)}
  </Inline>;
  const requestKeys = scope.requestKeys.filter(selected);
  const pageIds = scope.pageIds.filter(selected);
  const count = requestKeys.length + pageIds.length;
  return <Stack space="space.150" testId="setup-candidates">
    <Heading as="h3" size="small">Review candidates</Heading>
    <DiscoveryWarning message={gaps(result)} />
    {scope.requestKeys.length + scope.pageIds.length === 0
      ? <Text>No accessible candidates returned. Adjust the search or enter IDs manually.</Text>
      : <>
        <Text>Scanning checks the selected records for withdrawn advice. Remove any you want to skip.</Text>
        <Text>{requestKeys.length} of {scope.requestKeys.length} requests selected in {scope.projectKey}</Text>
        {choices(scope.requestKeys, 'request')}
        {scope.spaceId && <>
          <Text>{pageIds.length} of {scope.pageIds.length} pages selected in space {scope.spaceId}</Text>
          {choices(scope.pageIds, 'page')}
        </>}
      </>}
    <Inline space="space.100" shouldWrap>
      <Button appearance="primary" isDisabled={!count} onClick={() => apply({ ...scope, requestKeys, pageIds })}>
        Use selected IDs
      </Button>
      <Button onClick={cancel}>Cancel discovery</Button>
    </Inline>
  </Stack>;
}
