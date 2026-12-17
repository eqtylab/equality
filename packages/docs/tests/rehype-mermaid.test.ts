import assert from 'node:assert/strict';
import { test } from 'node:test';

import { interMeasurer } from '../src/internal/inter-measurer.ts';
import { rehypeBaseUrl } from '../src/internal/rehype-base-url.ts';
import { rehypeMermaid, type MermaidOptions } from '../src/internal/rehype-mermaid.ts';

interface TestNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  attributes?: Array<{ name: string; value: string }>;
  children?: TestNode[];
  position?: { start: { line: number } };
}

const FLOW = 'flowchart LR\n  A[Start] --> B[End]\n';

const fence = (source: string, language = 'mermaid', line = 1): TestNode => ({
  type: 'element',
  tagName: 'pre',
  properties: {},
  position: { start: { line } },
  children: [
    {
      type: 'element',
      tagName: 'code',
      properties: { className: [`language-${language}`] },
      children: [{ type: 'text', value: source }],
    },
  ],
});

function run(nodes: TestNode[], options: MermaidOptions = {}, path = '/p/page.mdx') {
  rehypeMermaid(options)({ type: 'root', children: nodes }, { path });
  return nodes;
}

const svgOf = (node: TestNode) => node.children![0]!.attributes![0]!.value;

test('a mermaid fence becomes an svg, set as html in MDX', () => {
  const [node] = run([fence(FLOW)]);
  assert.equal(node!.tagName, 'div');
  assert.deepEqual(node!.properties!.className, ['eq-mermaid']);
  assert.equal(node!.children![0]!.type, 'mdxJsxFlowElement');
  assert.equal(node!.children![0]!.attributes![0]!.name, 'set:html');
  assert.match(svgOf(node!), /^<svg [^]*Start[^]*<\/svg>$/);
});

test('plain Markdown gets a raw node, which MDX would drop', () => {
  const [node] = run([fence(FLOW)], {}, '/p/partial.md');
  assert.equal(node!.children![0]!.type, 'raw');
  assert.match(node!.children![0]!.value!, /^<svg /);
});

test('other fences are left alone', () => {
  const [node] = run([fence(FLOW, 'text')]);
  assert.deepEqual(node, fence(FLOW, 'text'));
});

test('a diagram that cannot be drawn stays a fence and reports its line in the file', () => {
  const errors: Array<[string | undefined, number | undefined]> = [];
  const broken = 'flowchart LR\n  A -->\n  B[[\n';
  const [node] = run([fence(broken, 'mermaid', 10)], {
    onError: (_message, filePath, line) => errors.push([filePath, line]),
  });
  assert.deepEqual(node, fence(broken, 'mermaid', 10));
  assert.deepEqual(errors, [['/p/page.mdx', 13]]);
});

test('click links go through the link transformers', () => {
  const [node] = run([fence(`${FLOW}  click A "/guide?a=1&b=2"\n`)], {
    links: [rehypeBaseUrl({ base: '/v3.9/' })],
  });
  assert.match(svgOf(node!), /<a href="\/v3\.9\/guide\?a=1&amp;b=2"/);
});

test('identical diagrams on one page do not share ids', () => {
  const titled = 'flowchart LR\n  accTitle: Same\n  A --> B\n';
  const ids = run([fence(titled), fence(titled)]).map(
    (node) => svgOf(node).match(/<title id="([^"]+)"/)![1]
  );
  assert.equal(new Set(ids).size, 2);
});

test('text is measured in Inter', () => {
  // Widths Chrome gives for @fontsource/inter at 16px.
  const close = (actual: number, expected: number) =>
    assert.ok(Math.abs(actual - expected) / expected < 0.02, `${actual} is not near ${expected}`);
  close(interMeasurer.width('Verify signature', 16, 0), 119.4);
  close(interMeasurer.width('Verify signature', 16, 1), 125.3);
  assert.equal(interMeasurer.width('é', 16, 0), interMeasurer.width('e', 16, 0));
});
