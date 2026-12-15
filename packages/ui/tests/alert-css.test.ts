import { beforeAll, describe, expect, it } from 'vitest';

import { compileCss, ruleBody } from './compile-css';

let css: string;

beforeAll(async () => {
  css = await compileCss('src/components/alert/alert.module.css');
}, 30_000);

describe('alert.module.css', () => {
  // An unbroken word, such as a long name or a CID, would otherwise set the text column's minimum
  // width and push the action past the alert's edge
  it.each(['.alert-title', '.alert-description', '.alert-body'])(
    'breaks a long word in %s rather than widening the text column',
    (selector) => {
      expect(ruleBody(css, selector)).toMatch(/[;{\s]overflow-wrap:\s*anywhere;/);
    }
  );
});
