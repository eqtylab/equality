import { beforeAll, describe, expect, it } from 'vitest';

import { compileCss, ruleBody } from './compile-css';

let css: string;

beforeAll(async () => {
  css = await compileCss('src/components/alert/alert.module.css');
}, 30_000);

describe('alert.module.css', () => {
  it.each(['.alert-title', '.alert-description', '.alert-body'])(
    'breaks a long word in %s rather than widening the text column',
    (selector) => {
      expect(ruleBody(css, selector)).toMatch(/[;{\s]overflow-wrap:\s*anywhere;/);
    }
  );

  it('wraps a code block in the body rather than widening the text column', () => {
    expect(ruleBody(css, '.alert-body')).toMatch(/& pre\s*{\s*white-space:\s*pre-wrap;/);
  });

  it('spaces the lines of a title that wraps with the body text style', () => {
    expect(ruleBody(css, '.alert-title')).toMatch(/line-height:[^;]*--eq-type-body-line-height/);
  });
});
