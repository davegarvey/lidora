import { createSignal, Show, For, onMount } from 'solid-js';
import { useApp } from '../state';
import { discoverFeed, normaliseFeedAddress } from '../feeds/discover';
import { upsertFeed } from '../db/feeds';
import { bulkUpsertItems } from '../db/items';
import { parsedToItems } from '../feeds/parse';
import { TagInput } from './TagInput';
import type { DiscoveredFeed } from '../feeds/discover';

export function AddFeedModal() {
  const ctx = useApp();
  const [url, setUrl] = createSignal('');
  const [discovered, setDiscovered] = createSignal<DiscoveredFeed | null>(null);
  const [discovering, setDiscovering] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [tags, setTags] = createSignal<string[]>([]);

  let inputRef: HTMLInputElement | undefined;

  onMount(() => {
    requestAnimationFrame(() => inputRef?.focus());
  });

  const discover = async () => {
    const address = normaliseFeedAddress(url());
    if (!address) {
      setError('Enter a site address, such as example.com');
      return;
    }
    setError(null);
    setDiscovered(null);
    setDiscovering(true);
    try {
      const d = await discoverFeed(address);
      if (!d) {
        setError("Couldn't find a feed there. Check the address, or paste the link to the site's RSS feed.");
      } else {
        setDiscovered(d);
      }
    } catch (e) {
      setError((e as Error).message || 'Discovery failed');
    } finally {
      setDiscovering(false);
    }
  };

  const allTags = () => {
    const seen = new Set<string>();
    for (const f of ctx.feeds()) {
      for (const t of f.tags ?? []) seen.add(t);
    }
    return [...seen];
  };

  const subscribe = async () => {
    const d = discovered();
    if (!d) return;
    await ctx.subscribeFeed({ url: d.url, title: d.title, htmlUrl: d.parsed.htmlUrl, tags: tags() }, { fetchNow: false });
    const feed = ctx.feeds().find((f) => f.url === d.url);
    if (!feed) return;
    const items = parsedToItems(d.parsed, feed.id);
    if (items.length > 0) await bulkUpsertItems(items);
    await upsertFeed({
      ...feed,
      lastFetched: Date.now(),
      lastItemPublishedAt: items.length > 0 ? Math.max(...items.map((i) => i.publishedAt)) : null,
    });
    await ctx.reloadFeeds();
    ctx.closeModal();
    void ctx.reloadItems();
  };

  return (
    <div class="modal add-feed">
      <div class="modal-header">Add feed</div>
      <div class="modal-body">
        <input
          ref={inputRef}
          type="url"
          placeholder="Website or feed address…"
          aria-label="Website or feed address"
          value={url()}
          onInput={(e) => { setUrl(e.currentTarget.value); setError(null); }}
          onPaste={() => !discovering() && setTimeout(() => void discover(), 0)}
          onKeyDown={(e) => e.key === 'Enter' && !discovering() && url().trim() && void discover()}
          disabled={!!discovered()}
        />
        <Show when={discovering()}>
          <p style={{ "font-size": "13px", color: "var(--subtext)", margin: "8px 0" }}>
            Discovering…
          </p>
        </Show>
        <Show when={error()}>
          <p class="error" role="alert">{error()}</p>
        </Show>
          <Show when={discovered()}>
            <div class="samples">
              <div>Found: <strong>{discovered()!.title}</strong></div>
              <Show when={discovered()!.samples.length > 0}>
                <div style={{ "font-size": "12px", "margin-top": "6px", color: "var(--subtext)" }}>
                  Recent items:
                </div>
                <ul>
                  <For each={discovered()!.samples}>{(s) => <li>{s}</li>}</For>
                </ul>
              </Show>
            </div>
            <div style={{ "margin-top": "10px" }}>
              <TagInput allTags={allTags()} value={tags()} onChange={setTags} placeholder="Add tags…" />
            </div>
          </Show>
      </div>
      <div class="modal-footer">
        <button class="btn subtle" onClick={() => ctx.closeModal()}>Cancel</button>
        <Show when={discovered()}>
          <button class="btn primary" onClick={() => void subscribe()}>Subscribe</button>
        </Show>
        <Show when={!discovered()}>
          <button class="btn primary" onClick={() => void discover()} disabled={discovering() || !url().trim()}>
            {error() ? 'Try again' : 'Discover'}
          </button>
        </Show>
      </div>
    </div>
  );
}
