import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';

import { compileCss, ruleBody } from './compile-css';

describe('input.module.css', () => {
  let css: string;
  let wrapper: string;

  beforeAll(async () => {
    css = await compileCss('src/components/input/input.module.css');
    wrapper = ruleBody(css, '.input-wrapper');
  });

  it('rings the wrapper when the text field inside it has keyboard focus', () => {
    const condition = wrapper.match(/&:has\(([^{]*)\)\s*\{[^}]*--tw-ring-shadow/)?.[1];
    expect(condition).toMatch(/^\s*:is\(input, textarea, select, \[contenteditable\]/);
    expect(condition).toMatch(/:focus-visible\s*$/);
  });

  it('leaves the wrapper unringed when a button in a slot has focus', () => {
    const condition = wrapper.match(/&:has\(([^{]*)\)\s*\{[^}]*--tw-ring-shadow/)?.[1];
    expect(condition).not.toMatch(/\*|button/);
  });

  it('never waits for the wrapper itself to take focus', () => {
    expect(wrapper).not.toMatch(/(^|\s)&:focus-visible/);
  });

  it('reads the ring from focus-ring-within rather than its own ring values', async () => {
    const source = await readFile('src/components/input/input.module.css', 'utf8');
    expect(source).toMatch(/@apply focus-ring-within;/);
    expect(source).not.toMatch(/ring-2|ring-offset-2|ring-focus-ring/);
  });

  it('has no rule for a bare .input class', () => {
    expect(css).not.toMatch(/\.input[\s[{]/);
  });
});

describe('the focus ring utilities', () => {
  it('draw focus-ring and focus-ring-within from one indicator', async () => {
    const utilities = await readFile('src/theme/theme-utilities.css', 'utf8');
    const body = (name: string) =>
      utilities.slice(
        utilities.indexOf(`@utility ${name} {`),
        utilities.indexOf('\n}\n', utilities.indexOf(`@utility ${name} {`))
      );
    expect(body('focus-ring')).toMatch(/@apply focus-visible:focus-ring-indicator;/);
    expect(body('focus-ring-within')).toMatch(/@apply focus-ring-indicator;/);
  });
});
