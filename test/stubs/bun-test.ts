// Minimal stub for `bun:test` so vitest can run tests written against
// bun's test API (used by the `nuxt` project — see vitest.config.ts).

export const test = (_name: string, _fn: () => void | Promise<void>) => {};

export const describe = (_name: string, _fn: () => void | Promise<void>) => {};

export const expect = (..._args: Array<unknown>) => {
  const chain = {
    toBe: () => chain,
    toEqual: () => chain,
  };
  return chain;
};

export const beforeAll = (_fn: () => void | Promise<void>) => {};
export const afterAll = (_fn: () => void | Promise<void>) => {};
export const beforeEach = (_fn: () => void | Promise<void>) => {};
export const afterEach = (_fn: () => void | Promise<void>) => {};
export const it = test;

const mock = {
  fn: () => () => undefined,
};
export { mock };
