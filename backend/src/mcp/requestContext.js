import { AsyncLocalStorage } from 'node:async_hooks';

const mcpContextStorage = new AsyncLocalStorage();
export function runWithMcpContext(context, fn) {
  return mcpContextStorage.run(context, fn);
}
export function getMcpContext() {
  return mcpContextStorage.getStore() || {};
}
export function resolveCartId(explicitCartId) {
  const ctx = mcpContextStorage.getStore();
  if (explicitCartId && explicitCartId !== 'default_user_cart') {
    return explicitCartId;
  }
  return ctx?.cartId || 'default_user_cart';
}
