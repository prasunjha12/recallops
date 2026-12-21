// Match the documented KVS set conflict (HTTP 409). Other failures remain errors.
export function createOnly(kvs) {
  return {
    get: key => kvs.get(key),
    async create(key, value) {
      try {
        await kvs.set(key, value, { keyPolicy: 'FAIL_IF_EXISTS' });
        return true;
      } catch (error) {
        if (error?.responseDetails?.status === 409) return false;
        throw error;
      }
    }
  };
}
