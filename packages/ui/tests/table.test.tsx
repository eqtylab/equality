import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { Checkbox } from '@/components/checkbox/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/dropdown-menu/dropdown-menu';
import { FormatDate } from '@/components/format-date/format-date';
import {
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  TableRowAction,
  TableRowRaised,
} from '@/components/table/table-components';
import styles from '@/components/table/table-components.module.css';

import { compileCss } from './compile-css';

const NAMES = ['Alice', 'Bob', 'Charlie'];

function ClickableTable({
  names = NAMES,
  onOpen = () => {},
  onMenuSelect = () => {},
  onCopy = () => {},
  actions = true,
}: {
  names?: string[];
  actions?: boolean;
  onOpen?: (name: string) => void;
  onMenuSelect?: (name: string) => void;
  onCopy?: (name: string) => void;
}) {
  return (
    <>
      <button>Before</button>
      <TableContainer columns="1fr auto">
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {names.map((name) => (
            <TableRow key={name} clickable onClick={() => onOpen(name)} data-testid={name}>
              <TableCell>{name}</TableCell>
              <TableCell>
                {actions && <button onClick={() => onCopy(name)}>{`Copy ${name}`}</button>}
                {actions && (
                  <DropdownMenu>
                    <DropdownMenuTrigger>{`${name} actions`}</DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onSelect={() => onMenuSelect(name)}>
                        Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem>Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableContainer>
      <button>After</button>
    </>
  );
}

describe('clickable TableRow', () => {
  it('puts only the first clickable row in the tab order', async () => {
    const user = userEvent.setup();
    render(<ClickableTable />);

    expect(screen.getByTestId('Alice').getAttribute('tabindex')).toBe('0');
    expect(screen.getByTestId('Bob').getAttribute('tabindex')).toBe('-1');
    expect(screen.getByTestId('Charlie').getAttribute('tabindex')).toBe('-1');

    screen.getByText('Before').focus();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByTestId('Alice'));
  });

  it('opens the focused row on Enter', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<ClickableTable onOpen={onOpen} />);

    screen.getByTestId('Bob').focus();
    await user.keyboard('{Enter}');
    expect(onOpen).toHaveBeenCalledExactlyOnceWith('Bob');
  });

  it('moves focus between rows with the arrow keys, Home and End', async () => {
    const user = userEvent.setup();
    render(<ClickableTable />);

    screen.getByTestId('Alice').focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByTestId('Bob'));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByTestId('Charlie'));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByTestId('Charlie'));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(screen.getByTestId('Bob'));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(screen.getByTestId('Alice'));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(screen.getByTestId('Charlie'));
  });

  it('keeps the tab stop on the last focused row, so one Tab leaves the table', async () => {
    const user = userEvent.setup();
    render(<ClickableTable actions={false} />);

    screen.getByTestId('Alice').focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByTestId('Bob').getAttribute('tabindex')).toBe('0');
    expect(screen.getByTestId('Alice').getAttribute('tabindex')).toBe('-1');

    await user.tab();
    expect(document.activeElement).toBe(screen.getByText('After'));

    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByTestId('Bob'));
  });

  it('moves the tab stop to the first row when the focused row is removed', () => {
    const { rerender } = render(<ClickableTable />);

    act(() => screen.getByTestId('Charlie').focus());
    expect(screen.getByTestId('Charlie').getAttribute('tabindex')).toBe('0');

    rerender(<ClickableTable names={['Alice', 'Bob']} />);
    expect(screen.getByTestId('Alice').getAttribute('tabindex')).toBe('0');
  });

  it("leaves a button's keys to the button", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onCopy = vi.fn();
    render(<ClickableTable onOpen={onOpen} onCopy={onCopy} />);

    screen.getByText('Copy Alice').focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByText('Copy Alice'));
    await user.keyboard('{Enter}');
    expect(onCopy).toHaveBeenCalledExactlyOnceWith('Alice');
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("doesn't open or move rows from a menu opened inside the row", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onMenuSelect = vi.fn();
    render(<ClickableTable onOpen={onOpen} onMenuSelect={onMenuSelect} />);

    screen.getByText('Alice actions').focus();
    await user.keyboard('{Enter}');
    const rename = await screen.findByRole('menuitem', { name: 'Rename' });
    expect(document.activeElement).toBe(rename);

    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.keyboard('{ArrowUp}{Enter}');

    expect(onMenuSelect).toHaveBeenCalledExactlyOnceWith('Alice');
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("doesn't open the row when a menu item inside it is clicked", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<ClickableTable onOpen={onOpen} />);

    await user.click(screen.getByText('Alice actions'));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('opens on click', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<ClickableTable onOpen={onOpen} />);

    await user.click(screen.getByText('Charlie'));
    expect(onOpen).toHaveBeenCalledExactlyOnceWith('Charlie');
  });

  it("doesn't make a row focusable without onClick", () => {
    function Selectable() {
      const [selected, setSelected] = useState(false);
      return (
        <TableContainer>
          <TableBody>
            <TableRow clickable data-testid="plain">
              <TableCell>Plain</TableCell>
            </TableRow>
            <TableRow data-testid="unstyled" onClick={() => setSelected(!selected)}>
              <TableCell>Unstyled</TableCell>
            </TableRow>
          </TableBody>
        </TableContainer>
      );
    }
    render(<Selectable />);

    expect(screen.getByTestId('plain').hasAttribute('tabindex')).toBe(false);
    expect(screen.getByTestId('unstyled').hasAttribute('tabindex')).toBe(false);
  });
});

describe('clicks on controls inside a clickable TableRow', () => {
  function ControlsRow({ onOpen }: { onOpen: () => void }) {
    return (
      <TableContainer>
        <TableBody>
          <TableRow clickable onClick={onOpen}>
            <TableCell>
              <label>
                Include
                <input type="checkbox" />
              </label>
            </TableCell>
            <TableCell>
              <select aria-label="Role">
                <option>Admin</option>
                <option>User</option>
              </select>
            </TableCell>
            <TableCell>
              <div role="switch" aria-checked="false" aria-label="Enabled" tabIndex={0} />
            </TableCell>
          </TableRow>
        </TableBody>
      </TableContainer>
    );
  }

  it("don't open the row", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<ControlsRow onOpen={onOpen} />);

    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByText('Include'));
    await user.selectOptions(screen.getByRole('combobox'), 'User');
    await user.click(screen.getByRole('switch'));
    expect(onOpen).not.toHaveBeenCalled();
  });
});

describe('TableRow with href and onClick', () => {
  function LinkedRow({ onOpen }: { onOpen: (event: React.MouseEvent) => void }) {
    return (
      <TableContainer>
        <TableBody>
          <TableRow clickable href="/agents/alice" onClick={onOpen}>
            <TableCell>
              <TableRowAction>Alice</TableRowAction>
            </TableCell>
          </TableRow>
        </TableBody>
      </TableContainer>
    );
  }

  it('runs onClick in place of following the link on a plain click', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn((event: React.MouseEvent) => event.defaultPrevented);
    render(<LinkedRow onOpen={onOpen} />);

    await user.click(screen.getByRole('link', { name: 'Alice' }));
    expect(onOpen).toHaveReturnedWith(true);
  });

  it('leaves a modified click to the browser, so it opens a new tab', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<LinkedRow onOpen={onOpen} />);
    const link = screen.getByRole('link', { name: 'Alice' });
    let prevented: boolean | undefined;
    link.addEventListener('click', (event) => {
      queueMicrotask(() => (prevented = event.defaultPrevented));
    });

    await user.keyboard('{Meta>}');
    await user.click(link);
    await user.keyboard('{/Meta}');
    expect(onOpen).not.toHaveBeenCalled();
    expect(prevented).toBe(false);
  });

  it('opens on Enter', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<LinkedRow onOpen={onOpen} />);

    act(() => screen.getByRole('link', { name: 'Alice' }).focus());
    await user.keyboard('{Enter}');
    expect(onOpen).toHaveBeenCalledOnce();
  });
});

describe('TableRow with text raised above its link', () => {
  function RaisedRow({
    onOpen,
    onAuxClick,
  }: {
    onOpen?: (event: React.MouseEvent) => void;
    onAuxClick?: (event: React.MouseEvent) => void;
  }) {
    return (
      <TableContainer>
        <TableBody>
          <TableRow href="/keys/abc" onClick={onOpen} onAuxClick={onAuxClick}>
            <TableCell>
              <TableRowAction>Deploy key</TableRowAction>
            </TableCell>
            <TableCell>
              <TableRowRaised>Production</TableRowRaised>
            </TableCell>
            <TableCell>
              <span className="relative z-20">Raised by hand</span>
            </TableCell>
            <TableCell>
              <TableRowRaised onClick={(event) => event.preventDefault()}>Copy</TableRowRaised>
            </TableCell>
            <TableCell>
              <button type="button">Revoke</button>
              <div role="button" tabIndex={0}>
                Rename
              </div>
            </TableCell>
          </TableRow>
        </TableBody>
      </TableContainer>
    );
  }

  const clickWith = async (
    user: ReturnType<typeof userEvent.setup>,
    keys: string[],
    target: Element
  ) => {
    for (const key of keys) await user.keyboard(`{${key}>}`);
    await user.click(target);
    for (const key of [...keys].reverse()) await user.keyboard(`{/${key}}`);
  };

  afterEach(() => vi.restoreAllMocks());

  it.each([
    [['Meta'], 'noopener'],
    [['Control'], 'noopener'],
    [['Shift'], 'noopener,popup'],
    [['Meta', 'Shift'], 'noopener'],
    [['Control', 'Shift'], 'noopener'],
  ])(
    'opens the URL on a %s click, in a new window only for Shift alone',
    async (keys, features) => {
      const user = userEvent.setup();
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      const onOpen = vi.fn();
      render(<RaisedRow onOpen={onOpen} />);

      await clickWith(user, keys, screen.getByText('Production'));
      expect(open).toHaveBeenCalledExactlyOnceWith('/keys/abc', '_blank', features);
      expect(onOpen).not.toHaveBeenCalled();
    }
  );

  it('opens the URL on a modified click of text raised by hand', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<RaisedRow onOpen={vi.fn()} />);

    await clickWith(user, ['Meta'], screen.getByText('Raised by hand'));
    expect(open).toHaveBeenCalledExactlyOnceWith('/keys/abc', '_blank', 'noopener');
  });

  it('opens the URL on a modified click when the row has no onClick', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<RaisedRow />);

    await clickWith(user, ['Meta'], screen.getByText('Production'));
    expect(open).toHaveBeenCalledExactlyOnceWith('/keys/abc', '_blank', 'noopener');
  });

  it('opens nothing on an Alt click, which the browser keeps for downloads', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const onOpen = vi.fn();
    render(<RaisedRow onOpen={onOpen} />);

    await clickWith(user, ['Alt'], screen.getByText('Production'));
    expect(open).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('opens the URL in a new tab on a middle click', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<RaisedRow onOpen={vi.fn()} />);

    await user.pointer({ keys: '[MouseMiddle]', target: screen.getByText('Production') });
    expect(open).toHaveBeenCalledExactlyOnceWith('/keys/abc', '_blank', 'noopener');
  });

  it('cancels a middle mousedown on raised text, so the browser starts no autoscroll', () => {
    render(<RaisedRow onOpen={vi.fn()} />);
    const down = (target: Element, button: number) => !fireEvent.mouseDown(target, { button });

    expect(down(screen.getByText('Production'), 1)).toBe(true);
    expect(down(screen.getByText('Production'), 0)).toBe(false);
    expect(down(screen.getByRole('link', { name: 'Deploy key' }), 1)).toBe(false);
    expect(down(screen.getByRole('button', { name: 'Revoke' }), 1)).toBe(false);
  });

  it("opens nothing on a middle click the app's onAuxClick prevents", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const onAuxClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
    render(<RaisedRow onOpen={vi.fn()} onAuxClick={onAuxClick} />);

    await user.pointer({ keys: '[MouseMiddle]', target: screen.getByText('Production') });
    expect(onAuxClick).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
  });

  it("leaves a modified or middle click on the row's link to the browser", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<RaisedRow onOpen={vi.fn()} />);
    const link = screen.getByRole('link', { name: 'Deploy key' });

    await clickWith(user, ['Meta'], link);
    await user.pointer({ keys: '[MouseMiddle]', target: link });
    expect(open).not.toHaveBeenCalled();
  });

  it.each(['Revoke', 'Rename'])(
    'opens nothing on a plain, modified or middle click of the %s control in the row',
    async (name) => {
      const user = userEvent.setup();
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      const onOpen = vi.fn();
      render(<RaisedRow onOpen={onOpen} />);
      const button = screen.getByRole('button', { name });

      await user.click(button);
      await clickWith(user, ['Meta'], button);
      await user.pointer({ keys: '[MouseMiddle]', target: button });
      expect(onOpen).not.toHaveBeenCalled();
      expect(open).not.toHaveBeenCalled();
    }
  );

  it('opens nothing on a click that ends selecting raised text', () => {
    const onOpen = vi.fn();
    const { unmount } = render(<RaisedRow onOpen={onOpen} />);
    const selectAndClick = () => {
      const text = screen.getByText('Production');
      window.getSelection()!.selectAllChildren(text);
      fireEvent.click(text);
      window.getSelection()!.removeAllRanges();
    };

    selectAndClick();
    expect(onOpen).not.toHaveBeenCalled();
    unmount();

    render(<RaisedRow />);
    const followed = vi.fn();
    screen.getByRole('link', { name: 'Deploy key' }).addEventListener('click', followed);
    selectAndClick();
    expect(followed).not.toHaveBeenCalled();
  });

  it('opens the row on a click while text elsewhere on the page is selected', () => {
    const onOpen = vi.fn();
    render(
      <>
        <p>Elsewhere</p>
        <RaisedRow onOpen={onOpen} />
      </>
    );
    window.getSelection()!.selectAllChildren(screen.getByText('Elsewhere'));
    fireEvent.click(screen.getByText('Production'));
    window.getSelection()!.removeAllRanges();
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('opens nothing on a click that raised text prevents, plain or modified', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const onOpen = vi.fn();
    const { unmount } = render(<RaisedRow onOpen={onOpen} />);

    await user.click(screen.getByText('Copy'));
    await clickWith(user, ['Meta'], screen.getByText('Copy'));
    expect(onOpen).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    unmount();

    render(<RaisedRow />);
    const followed = vi.fn();
    screen.getByRole('link', { name: 'Deploy key' }).addEventListener('click', followed);
    await user.click(screen.getByText('Copy'));
    expect(followed).not.toHaveBeenCalled();
  });

  it('runs onClick on a plain click', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const onOpen = vi.fn((event: React.MouseEvent) => event.defaultPrevented);
    render(<RaisedRow onOpen={onOpen} />);

    await user.click(screen.getByText('Production'));
    expect(onOpen).toHaveReturnedWith(true);
    expect(open).not.toHaveBeenCalled();
  });

  it('follows the link on a plain click when the row has no onClick', async () => {
    const user = userEvent.setup();
    render(<RaisedRow />);
    const followed = vi.fn();
    screen.getByRole('link', { name: 'Deploy key' }).addEventListener('click', followed);

    await user.click(screen.getByText('Production'));
    expect(followed).toHaveBeenCalledOnce();
  });
});

describe('TableRow controls', () => {
  let raised: string;

  beforeAll(async () => {
    const css = await compileCss('src/components/table/table-components.module.css');
    const at = css.indexOf('.table-row-raised');
    const rule = css.slice(css.lastIndexOf('}', at) + 1, css.indexOf('{', at));
    raised = rule
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(
        /\.(table-row--linked|table-row-raised|table-row-link|table-row-action)\b/g,
        (_, name: string) => `.${styles[name]}`
      )
      .trim();
  }, 30_000);

  const CONTROLS: [string, React.ReactElement][] = [
    ['a link', <a href="/docs">Docs</a>],
    ['a button', <button type="button">Revoke</button>],
    ['an input', <input aria-label="Note" />],
    ['a select', <select aria-label="Role" />],
    ['a textarea', <textarea aria-label="Comment" />],
    ['a label', <label>Include</label>],
    ['a role="button"', <div role="button" tabIndex={0} />],
    ['a role="checkbox"', <div role="checkbox" aria-checked="false" tabIndex={0} />],
    ['a role="switch"', <div role="switch" aria-checked="false" tabIndex={0} />],
    ['a role="menuitem"', <div role="menuitem" tabIndex={-1} />],
    ['a contenteditable=""', <div contentEditable="" suppressContentEditableWarning />],
    ['a contenteditable="true"', <div contentEditable suppressContentEditableWarning />],
  ];

  it.each(CONTROLS)(
    "sits above a linked row's link and takes its own click: %s",
    async (_, control) => {
      const user = userEvent.setup();
      const onOpen = vi.fn();
      render(
        <TableContainer>
          <TableBody>
            <TableRow href="/keys/abc" onClick={onOpen}>
              <TableCell>
                <TableRowAction>Deploy key</TableRowAction>
              </TableCell>
              <TableCell data-testid="cell">{control}</TableCell>
            </TableRow>
          </TableBody>
        </TableContainer>
      );
      const element = screen.getByTestId('cell').firstElementChild!;

      expect(element.matches(raised)).toBe(true);
      await user.click(element);
      expect(onOpen).not.toHaveBeenCalled();
    }
  );
});

describe('TableRowRaised', () => {
  let raised: string;

  beforeAll(async () => {
    const css = await compileCss('src/components/table/table-components.module.css');
    const at = css.indexOf('.table-row-raised');
    const rule = css.slice(css.lastIndexOf('}', at) + 1, css.indexOf('}', at));
    expect(rule).toMatch(/z-index:\s*20;/);
    expect(rule).toMatch(/position:\s*relative;/);
    raised = rule
      .slice(0, rule.indexOf('{'))
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(
        /\.(table-row--linked|table-row-raised|table-row-link|table-row-action)\b/g,
        (_, name: string) => `.${styles[name]}`
      )
      .trim();
  }, 30_000);

  function Row({ href }: { href?: string }) {
    return (
      <TableContainer>
        <TableBody>
          <TableRow href={href}>
            <TableCell>
              <TableRowRaised>Production</TableRowRaised>
            </TableCell>
            <TableCell>
              <TableRowRaised asChild>
                <FormatDate date="2026-12-04T12:00:00Z" timeZone="UTC" data-testid="expires" />
              </TableRowRaised>
            </TableCell>
            <TableCell>
              <TableRowRaised asChild>
                <FormatDate
                  date="2026-12-04T12:00:00Z"
                  displayAs="relative"
                  timeZone="UTC"
                  data-testid="relative"
                />
              </TableRowRaised>
            </TableCell>
            <TableCell>
              <div role="button" tabIndex={0}>
                Rename
              </div>
            </TableCell>
          </TableRow>
        </TableBody>
      </TableContainer>
    );
  }

  it("raises its text above a linked row's link, as a span or on its child", () => {
    render(<Row href="/keys/abc" />);
    const span = screen.getByText('Production');
    const time = screen.getByTestId('expires');
    expect(span.tagName).toBe('SPAN');
    expect(time.tagName).toBe('TIME');
    expect(time.parentElement?.tagName).toBe('TD');
    expect(span.matches(raised)).toBe(true);
    expect(time.matches(raised)).toBe(true);
  });

  it("raises a FormatDate's tooltip trigger on its child", () => {
    render(<Row href="/keys/abc" />);
    const trigger = screen.getByTestId('relative');
    expect(trigger.tagName).toBe('TIME');
    expect(trigger.tabIndex).toBe(0);
    expect(trigger.matches(raised)).toBe(true);
  });

  it("raises a [role='button'] control above a linked row's link", () => {
    render(<Row href="/keys/abc" />);
    expect(screen.getByRole('button', { name: 'Rename' }).matches(raised)).toBe(true);
  });

  it("leaves text in a row that isn't linked where it is", () => {
    render(<Row />);
    expect(screen.getByText('Production').matches(raised)).toBe(false);
  });
});

describe('TableRowAction', () => {
  function ActionTable({
    href,
    onOpen = () => {},
  }: {
    href?: (name: string) => string;
    onOpen?: (name: string) => void;
  }) {
    return (
      <>
        <button>Before</button>
        <TableContainer>
          <TableBody>
            {NAMES.map((name) => (
              <TableRow
                key={name}
                clickable
                href={href?.(name)}
                onClick={() => onOpen(name)}
                data-testid={name}
              >
                <TableCell>
                  <TableRowAction>{name}</TableRowAction>
                </TableCell>
                <TableCell>
                  <button>{`Copy ${name}`}</button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </TableContainer>
      </>
    );
  }

  it("is the row's link when the row has an href, named by its own text", () => {
    render(<ActionTable href={(name) => `/people/${name}`} />);

    const link = screen.getByRole('link', { name: 'Alice' });
    expect(link.getAttribute('href')).toBe('/people/Alice');
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });

  it('is a button when the row has only onClick, and opens the row on Enter and Space', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<ActionTable onOpen={onOpen} />);

    act(() => screen.getByRole('button', { name: 'Alice' }).focus());
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(onOpen).toHaveBeenNthCalledWith(1, 'Alice');
  });

  it("takes the row's tab stop and moves between rows with the arrow keys", async () => {
    const user = userEvent.setup();
    render(<ActionTable href={(name) => `/people/${name}`} />);

    expect(screen.getByTestId('Alice').hasAttribute('tabindex')).toBe(false);
    expect(screen.getByRole('link', { name: 'Alice' }).getAttribute('tabindex')).toBe('0');
    expect(screen.getByRole('link', { name: 'Bob' }).getAttribute('tabindex')).toBe('-1');

    screen.getByText('Before').focus();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Alice' }));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Bob' }));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Charlie' }));
  });

  it('styles the row as clickable without the clickable prop', () => {
    render(
      <TableContainer>
        <TableBody>
          <TableRow onClick={() => {}} data-testid="row">
            <TableCell>
              <TableRowAction>Alice</TableRowAction>
            </TableCell>
          </TableRow>
        </TableBody>
      </TableContainer>
    );

    expect(screen.getByTestId('row').className).toMatch(/table-row--clickable/);
  });

  it('opens the row when clicked', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<ActionTable onOpen={onOpen} />);

    await user.click(screen.getByRole('button', { name: 'Bob' }));
    await user.click(screen.getByRole('button', { name: 'Copy Bob' }));
    expect(onOpen).toHaveBeenCalledExactlyOnceWith('Bob');
  });
});

describe('a TableRow with an href and no TableRowAction', () => {
  it('puts only one row link in the tab order', () => {
    render(
      <TableContainer>
        <TableBody>
          {NAMES.map((name) => (
            <TableRow key={name} href={`/people/${name}`} hrefLabel={`Open ${name}`}>
              <TableCell>{name}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableContainer>
    );

    expect(screen.getByRole('link', { name: 'Open Alice' }).getAttribute('tabindex')).toBe('0');
    expect(screen.getByRole('link', { name: 'Open Bob' }).getAttribute('tabindex')).toBe('-1');
  });
});

describe('a TableRow with a selection checkbox', () => {
  it('stays reachable from the keyboard when it opens on click', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      <TableContainer>
        <TableBody>
          {NAMES.map((name) => (
            <TableRow key={name} clickable onClick={() => onOpen(name)} data-testid={name}>
              <TableCell>
                <Checkbox aria-label={`Select ${name}`} />
              </TableCell>
              <TableCell>{name}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableContainer>
    );

    expect(screen.getByTestId('Alice').getAttribute('tabindex')).toBe('0');
    act(() => screen.getByTestId('Alice').focus());
    await user.keyboard('{Enter}');
    expect(onOpen).toHaveBeenCalledExactlyOnceWith('Alice');

    await user.click(screen.getByRole('checkbox', { name: 'Select Bob' }));
    expect(onOpen).toHaveBeenCalledOnce();
  });
});

const rows = (props: { density?: 'regular' | 'comfortable' }) =>
  render(
    <TableContainer {...props}>
      <TableBody>
        <TableRow>
          <TableCell>A</TableCell>
        </TableRow>
      </TableBody>
    </TableContainer>
  ).container.firstElementChild!.className;

describe('TableContainer', () => {
  it('keeps regular rows by default', () => {
    expect(rows({})).not.toMatch(/table--comfortable/);
  });

  it('makes its rows comfortable when asked', () => {
    expect(rows({ density: 'comfortable' })).toMatch(/table--comfortable/);
  });
});

describe('TableCell', () => {
  const cell = (props: { identifier?: boolean }) =>
    render(
      <TableContainer>
        <TableBody>
          <TableRow>
            <TableCell {...props}>Alice</TableCell>
          </TableRow>
        </TableBody>
      </TableContainer>
    ).getByText('Alice').className;

  it('marks the cell that names the row when asked', () => {
    expect(cell({ identifier: true })).toMatch(/table-cell--identifier/);
  });

  it('leaves other cells unmarked', () => {
    expect(cell({})).not.toMatch(/table-cell--identifier/);
  });
});

describe('numeric cells', () => {
  it('right-align a header and its cells only when asked', () => {
    const { getByText } = render(
      <TableContainer>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead numeric>Runs</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Alice</TableCell>
            <TableCell numeric>42</TableCell>
          </TableRow>
        </TableBody>
      </TableContainer>
    );
    expect(getByText('Runs').className).toMatch(/table-head--numeric/);
    expect(getByText('42').className).toMatch(/table-cell--numeric/);
    expect(getByText('Name').className).not.toMatch(/numeric/);
    expect(getByText('Alice').className).not.toMatch(/numeric/);
  });
});
