// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { CommandPalette } from '../src/components/CommandPalette';

const searchItems = vi.hoisted(() => vi.fn());

vi.mock('../src/db/items', () => ({ searchItems }));
vi.mock('../src/state', () => ({
  useApp: () => ({ state: { riverScope: null, activeTags: [] }, feedMap: () => new Map(), closeModal: () => {} }),
}));

let dispose: (() => void) | undefined;
const type = (value: string) => {
  const input = document.querySelector('input')!;
  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
};

beforeEach(() => {
  document.body.innerHTML = '';
  searchItems.mockReset();
  dispose = render(() => <CommandPalette />, document.body);
});
afterEach(() => dispose?.());

it('says when a search finds nothing, and clears the message on the next edit', async () => {
  searchItems.mockResolvedValue([]);
  type('zebra');
  expect(document.querySelector('.no-results')).toBeNull();
  await vi.waitFor(() => expect(document.querySelector('[role="status"]')?.textContent).toContain('No results for “zebra”'));
  type('zebr');
  expect(document.querySelector('.no-results')).toBeNull();
});
