import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import { Badge } from '@/components/badge/badge';
import { EmptyTableState } from '@/components/empty-table-state/empty-table-state';
import { IconButton } from '@/components/icon-button/icon-button';
import {
  TableBody,
  TableCell,
  TableContainer,
  TableRow,
  TableRowAction,
} from '@/components/table/table-components';
import styles from '@/components/table/table-components.module.css';
import { TruncatedDescription } from '@/components/truncated-description/truncated-description';

import { compileCss } from './compile-css';

let quiet: string;
let rowName: string;

const hashed = (css: string, end: number) =>
  css
    .slice(css.lastIndexOf('}', end) + 1, end)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(
      /\.(table-body|table-row|table-cell|table-inner|table-cell--identifier)\b/g,
      (_, name: string) => `.${styles[name]}`
    )
    .trim();

beforeAll(async () => {
  const css = await compileCss('src/components/table/table-components.module.css');
  quiet = hashed(css, css.indexOf("[data-state='open']) {") + "[data-state='open'])".length);
  rowName = hashed(css, css.indexOf('{', css.indexOf('.table-cell--identifier,')))
    .split(',\n')
    .pop()!
    .trim();
}, 30_000);

const lastCell = (cell: React.ReactNode) =>
  render(
    <TableContainer columns="1fr auto">
      <TableBody>
        <TableRow>
          <TableCell>Alice</TableCell>
          <TableCell>{cell}</TableCell>
        </TableRow>
      </TableBody>
    </TableContainer>
  );

describe("quiet row actions in a table's last cell", () => {
  it("quiet the row's own action", () => {
    lastCell(<IconButton name="Ellipsis" label="Row actions" />);
    expect(screen.getByRole('button', { name: 'Row actions' }).matches(quiet)).toBe(true);
  });

  it("leave a closable badge's close button alone", () => {
    lastCell(
      <Badge closeable handleClosable={() => {}} closeLabel="Remove tag">
        Tag
      </Badge>
    );
    expect(screen.getByRole('button', { name: 'Remove tag' }).matches(quiet)).toBe(false);
  });

  it("leave a truncated description's Show more alone", () => {
    lastCell(<TruncatedDescription description={'A long description. '.repeat(20)} />);
    expect(screen.getByRole('button').matches(quiet)).toBe(false);
  });

  it("leave an empty table state's Clear Filters alone", () => {
    lastCell(
      <EmptyTableState icon="Search" title="No matches" showClearButton onClear={() => {}} />
    );
    expect(screen.getByRole('button').matches(quiet)).toBe(false);
  });

  it("leave a nested table's actions alone", () => {
    lastCell(
      <TableContainer columns="1fr auto">
        <TableBody>
          <TableRow>
            <TableCell>Detail</TableCell>
            <TableCell>
              <IconButton name="Ellipsis" label="Detail actions" />
            </TableCell>
          </TableRow>
        </TableBody>
      </TableContainer>
    );
    expect(screen.getByRole('button', { name: 'Detail actions' }).matches(quiet)).toBe(false);
  });
});

describe('the cell that names a row without a link or click', () => {
  it('reads in primary text, as it does in a clickable row', () => {
    render(
      <TableContainer columns="1fr">
        <TableBody>
          <TableRow>
            <TableCell>
              <TableRowAction>Alice</TableRowAction>
            </TableCell>
          </TableRow>
        </TableBody>
      </TableContainer>
    );
    const name = screen.getByText('Alice');
    expect(name.tagName).toBe('SPAN');
    expect(name.hasAttribute('data-table-row-action')).toBe(false);
    expect(name.closest('td')!.matches(rowName)).toBe(true);
  });
});
