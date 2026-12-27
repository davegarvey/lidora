// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { AddFeedModal } from '../src/components/AddFeedModal';

const discoverFeed = vi.hoisted(() => vi.fn());

vi.mock('../src/feeds/discover', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/feeds/discover')>(),
  discoverFeed,
}));
vi.mock('../src/state', () => ({ useApp: () => ({ feeds: () => [], closeModal: () => {} }) }));

let dispose: (() => void) | undefined;
const buttons = () => [...document.querySelectorAll('button')].map((button) => button.textContent?.trim());
const primary = () => document.querySelector<HTMLButtonElement>('.btn.primary')!;
const type = (value: string) => {
  const input = document.querySelector('input')!;
  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
};

beforeEach(() => {
  document.body.innerHTML = '';
  discoverFeed.mockReset();
  dispose = render(() => <AddFeedModal />, document.body);
});
afterEach(() => dispose?.());

describe('add feed address', () => {
  it('looks up a site typed without a scheme and shows no error while typing', () => {
    discoverFeed.mockReturnValue(new Promise(() => {}));
    type('h');
    expect(document.querySelector('.error')).toBeNull();
    type('harbour.example.com');
    primary().click();
    expect(discoverFeed).toHaveBeenCalledWith('https://harbour.example.com');
  });

  it('explains an unusable address on submit and clears the message on the next edit', () => {
    type('harbour');
    primary().click();
    expect(discoverFeed).not.toHaveBeenCalled();
    expect(document.querySelector('.error')?.textContent).toContain('example.com');
    type('harbour.');
    expect(document.querySelector('.error')).toBeNull();
  });

  it('offers one way to retry and one way to cancel when no feed is found', async () => {
    discoverFeed.mockResolvedValue(null);
    type('example.com');
    primary().click();
    await vi.waitFor(() => expect(document.querySelector('.error')?.textContent).toContain("Couldn't find a feed"));
    expect(buttons()).toEqual(['Cancel', 'Try again']);
  });
});
