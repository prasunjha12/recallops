// Never fall through to an installed bridge in the fixture server.
export async function invoke() {
  throw new Error('Bridge disabled. Use the injected fixture client.');
}
