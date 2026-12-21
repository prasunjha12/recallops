import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['checks/*/**/*.test.{js,jsx}'],
    expect: { requireAssertions: true }
  }
});
