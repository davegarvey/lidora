import { describe, expect, it, vi } from 'vitest';
import type { Item } from '../src/db/types';
import { navigateReaderByOffset, readerIndex } from '../src/readerNavigation';

const list = ['a', 'b', 'c'].map((id) => ({ id }) as Item);
const context = (currentItem: Item | null, focusedIndex: number) => ({
  state: { currentItem, focusedIndex },
  items: () => list,
  jumpTo: vi.fn(),
  openItem: vi.fn(async () => {}),
});

describe('reader position', () => {
  it('follows the open article when list focus is cleared or on another row', () => {
    expect(readerIndex(context(list[1], -1))).toBe(1);
    expect(readerIndex(context(list[1], 0))).toBe(1);
  });

  it('falls back to list focus when the open article is not in the list', () => {
    expect(readerIndex(context({ id: 'x' } as Item, 2))).toBe(2);
    expect(readerIndex(context(null, -1))).toBe(-1);
  });

  it('opens the neighbour of the open article after the pointer leaves the list', () => {
    const next = context(list[1], -1);
    navigateReaderByOffset(next, 1);
    expect(next.openItem).toHaveBeenCalledWith(list[2], true);
    expect(next.jumpTo).not.toHaveBeenCalled();

    const previous = context(list[1], 2);
    navigateReaderByOffset(previous, -1);
    expect(previous.openItem).toHaveBeenCalledWith(list[0], true);
  });

  it('stays put at either end of the list', () => {
    const last = context(list[2], -1);
    navigateReaderByOffset(last, 1);
    expect(last.openItem).not.toHaveBeenCalled();
    const first = context(list[0], -1);
    navigateReaderByOffset(first, -1);
    expect(first.openItem).not.toHaveBeenCalled();
  });
});
