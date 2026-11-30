import path from 'node:path';
import tailwindcss from '@tailwindcss/postcss';
import postcss from 'postcss';
import { beforeAll, describe, expect, it } from 'vitest';

import { ruleBody } from './compile-css';

const roles = [
  'display-1',
  'display-2',
  'title-1',
  'metric',
  'title-2',
  'section',
  'body',
  'data',
  'prose',
  'caption',
  'title',
];
const weighted = ['display-1', 'display-2', 'title-1', 'title-2', 'section', 'title', 'metric'];

const source =
  '@source inline("text-display-1 text-display-2 text-title-1 text-metric text-title-2 text-section text-body text-data text-prose text-caption text-title");';
const entries = {
  global: `@import 'tailwindcss/theme.css';\n@import '../src/theme/global-theme-config.css';\n${source}`,
  scoped: `@import '../src/theme/theme.module.css';\n${source}`,
};

const css: Record<string, string> = {};

beforeAll(async () => {
  const from = path.resolve(process.cwd(), 'tests/type-utilities.fixture.css');
  for (const [name, fixture] of Object.entries(entries)) {
    css[name] = (await postcss([tailwindcss()]).process(fixture, { from })).css;
  }
}, 30_000);

describe.each(Object.keys(entries))('a consumer build of the %s theme', (entry) => {
  it.each(['3xs', '2xs', 'xs', 'sm', 'md', 'lg', 'xl'])('declares --eq-size-%s', (step) => {
    expect(css[entry]).toMatch(new RegExp(`--eq-size-${step}:\\s*calc\\(`));
  });

  it.each(roles)('text-%s emits the decision, and an explicit class still wins', (role) => {
    const body = ruleBody(css[entry], `.text-${role}`);
    expect(body).toContain(`font-size: var(--eq-type-${role}-font-size)`);
    expect(body).toContain(`line-height: var(--tw-leading, var(--eq-type-${role}-line-height))`);
    if (weighted.includes(role)) {
      expect(body).toContain(
        `font-weight: var(--tw-font-weight, var(--eq-type-${role}-font-weight))`
      );
    }
    expect(body).not.toContain('var(--text-');
  });

  it.each(['display-1', 'display-2'])('text-%s emits its letter spacing', (role) => {
    expect(ruleBody(css[entry], `.text-${role}`)).toContain(
      `letter-spacing: var(--tw-tracking, var(--eq-type-${role}-letter-spacing))`
    );
  });
});
