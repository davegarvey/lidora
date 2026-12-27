import type { Item } from './db/types';

interface ReaderNavigationContext {
  state: { focusedIndex: number; currentItem?: Item | null };
  items: () => Item[];
  jumpTo: (offset: number) => void;
  openItem: (item: Item, replace?: boolean) => Promise<void>;
}

export function readerIndex(ctx: Pick<ReaderNavigationContext, 'state' | 'items'>): number {
  const openId = ctx.state.currentItem?.id;
  const open = openId ? ctx.items().findIndex((item) => item.id === openId) : -1;
  return open >= 0 ? open : ctx.state.focusedIndex;
}

export function navigateReaderByOffset(ctx: ReaderNavigationContext, offset: number): void {
  const list = ctx.items();
  const openId = ctx.state.currentItem?.id;
  const open = openId ? list.findIndex((item) => item.id === openId) : -1;
  if (open < 0) ctx.jumpTo(offset);
  const item = list[open < 0 ? ctx.state.focusedIndex : open + offset];
  if (item) void ctx.openItem(item, true);
}
