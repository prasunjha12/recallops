// Browser-only Forge boundary. The resolver and synthetic site live in the Playwright process.
export * from '../../tools/base/ui-kit.jsx';
export const invoke = (method, input) => window.p05Invoke(method, input);
export const useProductContext = () => ({ accountId: 'agent-1' });
export default { render() {} };
