/**
 * Draws each ```mermaid fence as an SVG at build time, so a page ships the diagram and no
 * renderer. Colors come from the `--pele-*` variables in mermaid.css and follow the theme.
 */
import { createHash } from 'node:crypto';
import { PeleError, render } from 'pele';
import { visit } from 'unist-util-visit';

import { interMeasurer } from './inter-measurer.ts';

interface Node {
  type: string;
  tagName?: string;
  name?: string;
  value?: string;
  properties?: Record<string, unknown>;
  attributes?: Array<{ type: string; name: string; value: string }>;
  children?: Node[];
  position?: { start: { line: number } };
}

interface VFile {
  path?: string;
}

type LinkTransformer = (tree: unknown, file?: VFile) => void;

export interface MermaidOptions {
  /**
   * The page's own link transformers, run over a diagram's `click` links. They never see the
   * SVG otherwise: it enters the tree as a string.
   */
  links?: LinkTransformer[];
  /** Called when a diagram cannot be drawn. Its fence is left to render as code. */
  onError?: (message: string, filePath: string | undefined, line: number | undefined) => void;
}

/** Equality's body size. */
const FONT_SIZE = 14;
/** Below this a label is too small to read, so a wide diagram scrolls instead of shrinking. */
const MIN_FONT_SIZE = 11;
/** The text column at its widest, `--eq-docs-content-max`. */
const COLUMN_WIDTH = 768;

function textOf(node: Node): string {
  if (node.type === 'text') return node.value ?? '';
  return (node.children ?? []).map(textOf).join('');
}

function isMermaid(code: Node): boolean {
  const raw = code.properties?.className ?? code.properties?.class;
  const names = Array.isArray(raw) ? raw.map(String) : String(raw ?? '').split(/\s+/);
  return names.some((name) => name.toLowerCase() === 'language-mermaid');
}

function rewriteLinks(svg: string, transformers: LinkTransformer[], file?: VFile): string {
  return svg.replace(/(<a href=")([^"]*)"/g, (_match, open: string, escaped: string) => {
    const anchor = {
      type: 'element',
      tagName: 'a',
      properties: { href: escaped.replaceAll('&amp;', '&') },
      children: [],
    };
    const tree = { type: 'root', children: [anchor] };
    for (const transform of transformers) transform(tree, file);
    return `${open}${anchor.properties.href.replaceAll('&', '&amp;')}"`;
  });
}

/** MDX drops `raw` nodes, and plain Markdown has no components, so each needs its own form. */
function rawHtml(html: string, file?: VFile): Node {
  if (!file?.path?.split('?')[0]!.endsWith('.mdx')) return { type: 'raw', value: html };
  return {
    type: 'mdxJsxFlowElement',
    name: 'Fragment',
    attributes: [{ type: 'mdxJsxAttribute', name: 'set:html', value: html }],
    children: [],
  };
}

export function rehypeMermaid(options: MermaidOptions = {}) {
  const { links = [], onError } = options;

  return function transformer(tree: unknown, file?: VFile) {
    let index = 0;

    visit(tree as never, 'element', (node: Node) => {
      if (node.tagName !== 'pre') return;
      const code = node.children?.find((child) => child.tagName === 'code');
      if (!code || !isMermaid(code)) return;

      const source = textOf(code);
      // Ids are global to the page, and a page can hold partials with diagrams of their own.
      const id = createHash('sha256')
        .update(`${file?.path ?? ''}\0${index++}\0${source}`)
        .digest('hex')
        .slice(0, 8);

      let diagram;
      try {
        diagram = render(source, {
          measurer: interMeasurer,
          fontSize: FONT_SIZE,
          maxWidth: COLUMN_WIDTH,
          idPrefix: `mermaid-${id}`,
        });
      } catch (error) {
        if (!(error instanceof PeleError)) throw error;
        const fenceLine = node.position?.start.line;
        onError?.(error.message, file?.path, fenceLine && fenceLine + error.line);
        return;
      }

      const minWidth = Math.floor((diagram.width * MIN_FONT_SIZE) / FONT_SIZE);
      node.tagName = 'div';
      node.properties = {
        className: ['eq-mermaid'],
        dataEqChrome: '',
        // Focusable so a diagram too wide for the page can be scrolled from the keyboard.
        tabIndex: 0,
        role: 'group',
        ariaLabel: 'Diagram',
        style: `--eq-mermaid-min-width: ${minWidth}px`,
      };
      node.children = [rawHtml(rewriteLinks(diagram.svg, links, file), file)];
    });
  };
}
