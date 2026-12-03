import { beforeAll, describe, expect, it } from 'vitest';

import { compileCss, ruleBody } from './compile-css';

describe('input.module.css', () => {
  let css: string;

  beforeAll(async () => {
    css = await compileCss('src/components/input/input.module.css');
  });

  it('rings the wrapper when the input inside it has keyboard focus', () => {
    const wrapper = ruleBody(css, '.input-wrapper');
    expect(wrapper).toMatch(/&:has\(\*:is\(:focus-visible\)\)\s*\{[^}]*--tw-ring-shadow/);
  });

  it('never waits for the wrapper itself to take focus', () => {
    const wrapper = ruleBody(css, '.input-wrapper');
    expect(wrapper).not.toMatch(/(^|\s)&:focus-visible/);
  });

  it('has no rule for a bare .input class', () => {
    expect(css).not.toMatch(/\.input[\s[{]/);
  });
});
