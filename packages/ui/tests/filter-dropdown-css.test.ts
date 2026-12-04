import { beforeAll, describe, expect, it } from 'vitest';

import { compileCss, ruleBody } from './compile-css';

let css: string;

beforeAll(async () => {
  css = await compileCss('src/components/filter-dropdown/filter-dropdown.module.css');
}, 30_000);

describe('filter-dropdown.module.css', () => {
  it('wraps a long option label instead of cutting it with an ellipsis', () => {
    const label = ruleBody(css, '.option-label');
    expect(label).toMatch(/overflow-wrap:\s*anywhere/);
    expect(label).not.toMatch(/text-overflow|white-space:\s*nowrap/);
  });
});
