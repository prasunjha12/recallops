import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [data, setData] = useState('Loading...');
  useEffect(() => {
    const unavailable = 'Unable to load the greeting.';
    invoke('getText').then(
      value => setData(typeof value === 'string' ? value : unavailable),
      () => setData(unavailable)
    );
  }, []);

  return (
    <>
      <Heading as="h1" size="large">recallOps</Heading>
      <Text>{data}</Text>
    </>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
