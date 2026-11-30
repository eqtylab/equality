import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const packageRoot = path.resolve(__dirname, '..');

const runPlainNode = (args: string[]) =>
  execFileSync(process.execPath, args, {
    cwd: packageRoot,
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '' },
  }).trim();

describe('@eqtylab/equality/cn in plain Node', () => {
  it('is built', () => {
    expect(
      existsSync(path.join(packageRoot, 'dist/lib/cn.js')),
      'run `pnpm build` in packages/ui first'
    ).toBe(true);
  });

  it('imports as ESM with no CSS handling and keeps a text style beside a colour', () => {
    const out = runPlainNode([
      '--input-type=module',
      '-e',
      "import { cn } from '@eqtylab/equality/cn'; console.log(cn('text-display-2', 'text-text-secondary'));",
    ]);
    expect(out).toBe('text-display-2 text-text-secondary');
  });

  it('requires as CommonJS with no CSS handling', () => {
    const out = runPlainNode([
      '-e',
      "const { cn } = require('@eqtylab/equality/cn'); console.log(cn('size-4', 'size-(--eq-size-sm)'));",
    ]);
    expect(out).toBe('size-(--eq-size-sm)');
  });
});

describe('the main entry and @eqtylab/equality/cn', () => {
  const styles = [
    'display-1',
    'display-2',
    'title-1',
    'title-2',
    'section',
    'body',
    'data',
    'prose',
    'caption',
  ];

  it('merge every text style the same way, from the built bundles', async () => {
    const main = await import('../dist/index.js');
    const subpath = await import('../dist/lib/cn.js');
    for (const style of styles) {
      for (const input of [
        [`text-${style}`, 'text-text-secondary'],
        ['text-body', `text-${style}`],
        [`text-${style}`, 'text-caption'],
      ]) {
        expect(main.cn(...input), input.join(' ')).toBe(subpath.cn(...input));
      }
      expect(main.cn(`text-${style}`, 'text-text-secondary')).toBe(
        `text-${style} text-text-secondary`
      );
    }
  });
});
