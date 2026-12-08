import { beforeAll, describe, expect, it } from 'vitest';

import { compileCss, ruleBody } from './compile-css';

let css: string;

beforeAll(async () => {
  css = await compileCss('src/components/segmented-controls/segmented-controls.module.css');
}, 30_000);

describe('segmented-controls.module.css', () => {
  it('fills the container when full width', () => {
    expect(ruleBody(css, '.segmented-controls--full-width')).toMatch(/[;{\s]width:\s*100%;/);
  });

  it('gives every full-width segment an equal share, however long its label', () => {
    const body = ruleBody(css, '.segmented-controls--full-width .segment');
    expect(body).toMatch(/[;{\s]flex:\s*1;/);
    expect(body).toMatch(/[;{\s]min-width:\s*(0|calc\(0\.25rem \* 0\));/);
    expect(body).toMatch(/[;{\s]justify-content:\s*center;/);
  });

  it('cuts off a full-width label that does not fit with an ellipsis', () => {
    const body = ruleBody(css, '.segmented-controls--full-width .segment-label');
    expect(body).toMatch(/[;{\s]overflow:\s*hidden;/);
    expect(body).toMatch(/[;{\s]text-overflow:\s*ellipsis;/);
  });

  it('lets full-width icon-only segments stretch instead of staying square', () => {
    expect(ruleBody(css, '.segmented-controls--full-width .segment--icon-only')).toMatch(
      /[;{\s]aspect-ratio:\s*auto;/
    );
  });

  it('keeps icons and suffixes whole while a label shrinks', () => {
    expect(ruleBody(css, '.segment-icon,\n.segment-suffix')).toMatch(/[;{\s]flex-shrink:\s*0;/);
  });
});
