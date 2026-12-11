import { beforeAll, describe, expect, it } from 'vitest';

import { compileCss, ruleBody } from './compile-css';

let dialog: string;
let alert: string;

beforeAll(async () => {
  dialog = await compileCss('src/components/dialog/dialog.module.css');
  alert = await compileCss('src/components/alert-dialog/alert-dialog.module.css');
}, 30_000);

describe('dialog rhythm', () => {
  it('draws no rule between the header, body and footer', () => {
    for (const rule of ['.dialog-header', '.dialog-footer']) {
      expect(ruleBody(dialog, rule)).not.toMatch(/border-(top|bottom)-width/);
    }
  });

  it('shows an edge rule only while the body is scrolled past it', () => {
    const body = ruleBody(dialog, '.dialog-body');
    expect(body.match(/no-repeat local/g)).toHaveLength(2);
    expect(
      body.match(/var\(--color-border\)\) (top|bottom) \/ 100% 1px no-repeat scroll/g)
    ).toHaveLength(2);
  });

  it('sets both titles in section', () => {
    expect(ruleBody(dialog, '.dialog-title')).toMatch(/var\(--eq-type-section-font-size\)/);
    expect(ruleBody(alert, '.alert-dialog-title')).toMatch(/var\(--eq-type-section-font-size\)/);
  });

  it('keeps both kinds 16px from the screen edges, with rounded corners at every width', () => {
    expect(ruleBody(dialog, '.dialog-content')).toMatch(/width:\s*calc\(100% - 2rem\)/);
    const content = ruleBody(alert, '.alert-dialog-content');
    expect(content).toMatch(/width:\s*calc\(100% - 2rem\)/);
    expect(content).toMatch(/^\s*border-radius:/m);
  });

  it('left-aligns a confirmation at every width and lines its buttons up', () => {
    expect(ruleBody(alert, '.alert-dialog-header')).not.toMatch(/text-align:\s*center/);
    expect(alert).not.toMatch(/\.alert-dialog-cancel/);
  });
});
