import { readFile } from 'node:fs/promises';
import path from 'node:path';
import tailwindcss from '@tailwindcss/postcss';
import postcss from 'postcss';

// Resolved from the working directory: under jsdom, paths built from import.meta.url fail with ENOENT
export async function compileCss(file: string): Promise<string> {
  const from = path.resolve(process.cwd(), file);
  const result = await postcss([tailwindcss()]).process(await readFile(from, 'utf8'), { from });
  return result.css;
}

// The body of the first rule for selector, nested blocks included. A rule whose selector starts its
// line wins, so `.alert-title` never finds `.alert--with-icon .alert-title`; failing that, the end
// of a longer selector, such as the last of a selector list, matches.
export function ruleBody(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const anchored = new RegExp(`(^|\\n)[ \\t]*${escaped} \\{`).exec(css);
  const start = anchored ? anchored.index : css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no rule for ${selector}`);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(css.indexOf('{', start) + 1, i);
  }
  throw new Error(`unclosed rule for ${selector}`);
}
