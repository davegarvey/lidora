import { For, Show, Switch, Match, createSignal, createMemo, createEffect, onCleanup } from 'solid-js';
import { useApp } from '../state';
import { refreshTargetForSelection } from '../feeds/scope';
import type { Item } from '../db/types';
import { getDbStatus, onDbStatusChange } from '../db/open';
import { relativeTime } from '../util/time';
import { Star, CircleCheck, ThumbsDown, ThumbsUp, Plus, Sparkles, FileUp } from 'lucide-solid';
import { CircleIcon, CircleCheckIcon } from './Icons';
import { RiverHeader } from './RiverHeader';
import { riverListState, sameRiverListState, type RiverListState } from './river-state';

const KEYBOARD_SETTLE_MS = 2000;

export function River() {
  const ctx = useApp();
  let containerRef: HTMLDivElement | undefined;
  const [scrolled, setScrolled] = createSignal(false);
  const [now, setNow] = createSignal(Date.now());
  const updateNow = () => {
    if (document.visibilityState !== 'hidden') setNow(Date.now());
  };
  const nowTimer = setInterval(updateNow, 60_000);
  document.addEventListener('visibilitychange', updateNow);
  onCleanup(() => {
    clearInterval(nowTimer);
    document.removeEventListener('visibilitychange', updateNow);
  });

  const visibleItems = ctx.items;

  // Auto-scroll to the focused item when focusedIndex changes.
  // Guards against re-scrolling on periodic data reloads (idx === lastFocusedIdx).
  let lastFocusedEl: HTMLElement | null = null;
  let lastFocusedIdx = -1;
  let mouseNav = false;
  let lastKeyboardNav = 0;
  let mouseMoved = false;
  let lastMouseMoveTime = 0;

  createEffect(() => {
    const items = visibleItems();
    const returnToId = ctx.state.returnToItemId;
    const idx = ctx.state.focusedIndex;

    if (returnToId != null) {
      const found = items.findIndex((i) => i.id === returnToId);
      if (found >= 0) {
        const els = containerRef?.querySelectorAll('[data-item-idx]') ?? [];
        (els[found] as HTMLElement | undefined)?.scrollIntoView({ behavior: 'instant', block: 'center' });
      }
      ctx.setState({ returnToItemId: null, ...(found >= 0 ? { focusedIndex: found } : {}) });
      return;
    }

    if (idx < 0 || idx >= items.length) { lastFocusedIdx = -1; return; }
    if (idx === lastFocusedIdx) return;
    const els = containerRef?.querySelectorAll('[data-item-idx]') ?? [];
    const target = els[idx] as HTMLElement | undefined;
    if (target && target !== lastFocusedEl) {
      if (mouseNav) {
        // Mouse hover: highlight only, don't scroll.
        lastFocusedEl = target;
        lastFocusedIdx = idx;
        mouseNav = false;
        return;
      }
      lastKeyboardNav = performance.now();
      mouseMoved = false;
      target.scrollIntoView({
        behavior: 'auto',
        block: 'center',
      });
      lastFocusedEl = target;
      mouseNav = false;
    }
    lastFocusedIdx = idx;
  });

  // Clear focusedIndex when the user scrolls manually (wheel / trackpad).
  // Scroll events are unreliable — they fire for both programmatic and manual
  // scrolls — so we use wheel events which are always user-initiated.
  createEffect(() => {
    const el = containerRef;
    if (!el) return;
    const onWheel = () => {
      if (ctx.state.focusedIndex >= 0) ctx.setState({ focusedIndex: -1 });
    };
    el.addEventListener('wheel', onWheel, { passive: true });
    onCleanup(() => el.removeEventListener('wheel', onWheel));
  });

  createEffect(() => {
    const el = containerRef;
    if (!el) return;
    const onScrollEnd = () => {
      if (ctx.state.focusedIndex < 0 || ctx.state.focusedIndex !== lastFocusedIdx) return;
      if (performance.now() - lastKeyboardNav > KEYBOARD_SETTLE_MS) return;
      lastFocusedEl?.scrollIntoView({ behavior: 'auto', block: 'center' });
    };
    el.addEventListener('scrollend', onScrollEnd);
    onCleanup(() => el.removeEventListener('scrollend', onScrollEnd));
  });

  createEffect(() => {
    const el = containerRef;
    if (!el) return;
    const onInput = () => ctx.noteListInput('other');
    const events = ['wheel', 'pointerdown', 'touchstart', 'touchmove', 'keydown'] as const;
    for (const name of events) el.addEventListener(name, onInput, { passive: true });
    onCleanup(() => { for (const name of events) el.removeEventListener(name, onInput); });
  });

  // Render items swipe handler (touch-only, gmail-style reveal).
  const SWIPE_DEAD_ZONE = 8;
  const SWIPE_AXIS_LOCK = 10;
  const SWIPE_CLAMP = 80;
  const SWIPE_TRIGGER = 60;
  const isTouchDevice = typeof window !== 'undefined' && window.matchMedia('(any-pointer: coarse)').matches;
  let swiped = false;
  const onStart = (e: PointerEvent, item: Item) => {
    if (!isTouchDevice) return;
    if (e.pointerType !== 'touch') return;
    const startX = e.clientX, startY = e.clientY;
    const el = e.currentTarget as HTMLElement;
    const container = el.closest('.swipe-container') as HTMLElement | null;
    el.style.transform = '';
    if (container) container.classList.remove('swiping');
    el.setPointerCapture(e.pointerId);
    let active = false;
    const setSwiping = (on: boolean) => {
      if (container) container.classList.toggle('swiping', on);
    };
    const reset = () => {
      el.style.transform = '';
      setSwiping(false);
    };
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!active) {
        if (Math.abs(dy) >= SWIPE_AXIS_LOCK && Math.abs(dy) > Math.abs(dx)) {
          cleanup();
          return;
        }
        if (Math.abs(dx) <= SWIPE_DEAD_ZONE) return;
        active = true;
        setSwiping(true);
      }
      const clamped = Math.max(-SWIPE_CLAMP, Math.min(SWIPE_CLAMP, dx));
      el.style.transform = `translateX(${clamped}px)`;
    };
    const onEnd = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      reset();
      swiped = active;
      if (active) {
        if (dx > SWIPE_TRIGGER) {
          void ctx.markReadAndSync(item, !item.read);
        } else if (dx < -SWIPE_TRIGGER) {
          void ctx.toggleStar(item);
        }
      }
      cleanup();
    };
    const cleanup = () => {
      reset();
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onEnd);
      el.removeEventListener('pointercancel', cleanup);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onEnd);
    el.addEventListener('pointercancel', cleanup);
  };

  // Reactive loading/empty/items decision. A memo means the Loading→Empty
  // transition fires when `hydrated` flips even if the (empty) list identity
  // stays the same — an inline expression in <For fallback> only re-evaluates
  // when the list changes and would stick on "Loading…" for an empty boot.
  const listState = createMemo<RiverListState>(() => riverListState({
    itemCount: visibleItems().length,
    hydrated: ctx.hydrated(),
    feeds: ctx.feeds(),
    scope: refreshTargetForSelection(ctx.feeds(), ctx.state.riverScope, ctx.state.activeTags),
    fetching: ctx.fetchingFeeds(),
    feedErrors: ctx.feedErrors(),
  }), { kind: 'loading' }, { equals: sameRiverListState });
  const [dbStatus, setDbStatus] = createSignal(getDbStatus());
  onCleanup(onDbStatusChange(() => setDbStatus(getDbStatus())));
  const loadingMessage = () => {
    if (dbStatus() === 'blocked') return 'Close other Lidora tabs to finish updating…';
    if (dbStatus() === 'upgrading') return 'Updating your library…';
    const fetching = ctx.fetchingFeeds();
    const scope = refreshTargetForSelection(ctx.feeds(), ctx.state.riverScope, ctx.state.activeTags);
    const isFetchingVisibleFeeds = [...scope].some((id) => fetching.has(id));
    return isFetchingVisibleFeeds ? 'Fetching your feeds…' : 'Loading…';
  };

  return (
    <main class="river" id="article-list" ref={containerRef} onScroll={(e) => { setScrolled(e.currentTarget.scrollTop > 0); ctx.noteListInput('scroll'); ctx.recomputeArrivalsAbove(); }} onMouseLeave={() => ctx.setState({ focusedIndex: -1 })} onMouseMove={() => { mouseMoved = true; lastMouseMoveTime = performance.now(); }}>
      <RiverHeader scrolled={scrolled()} />
      <div class="river-inner">
        <Show when={listState().kind === 'items'} fallback={
          <Switch fallback={<EmptyState />}>
            <Match when={listState().kind === 'loading'}>
              <LoadingMessage message={loadingMessage()} />
            </Match>
            <Match when={asState(listState(), 'fetching-new')}>
              {(state) => <LoadingMessage message={state().message} />}
            </Match>
            <Match when={asState(listState(), 'first-fetch-failed')}>
              {(state) => <FirstFetchFailed feedId={state().feedId} feedTitle={state().feedTitle} error={state().error} />}
            </Match>
          </Switch>
        }>
          <For each={visibleItems()}>
            {(item, idx) => (
            <div class="swipe-container" data-item-id={item.id} data-item-idx={idx()}>
              <div class="swipe-reveal left">
                <CircleCheck size={22} />
              </div>
              <div class="swipe-reveal right">
                <Star size={22} />
              </div>
              <article
                class={`river-item ${item.read ? 'read' : 'unread'}`}
                classList={{ focused: idx() === ctx.state.focusedIndex }}
                onPointerDown={(e) => onStart(e, item)}
                onClick={() => {
                  if (swiped) { swiped = false; return; }
                  void ctx.openItem(item);
                }}
                onMouseEnter={() => {
                  if (performance.now() - lastMouseMoveTime > 200) return;
                  if (performance.now() - lastKeyboardNav < 500 && !mouseMoved) return;
                  mouseNav = true;
                  ctx.setState({ focusedIndex: idx() });
                }}
              >
                <div class="body">
                  <div class="meta">
                    <span class="source">{ctx.feedMap().get(item.feedId)?.title ?? ''}</span>
                    <span class="time">{relativeTime(item.publishedAt, now())}</span>
                  </div>
                  <h3 class="title">
                    {item.title}
                  </h3>
                  <Show when={item.excerpt}>
                    <div class="excerpt">{item.excerpt}</div>
                  </Show>
                </div>
                <div class="actions">
                  <button
                    class="action-btn ranking-feedback"
                    title={`More from ${ctx.feedMap().get(item.feedId)?.title ?? 'this feed'}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      void ctx.setFeedRankingFeedback(item.feedId, 'more');
                    }}
                    aria-label={`More from ${ctx.feedMap().get(item.feedId)?.title ?? 'this feed'}`}
                    aria-pressed={ctx.settings().feedRankingFeedback?.[item.feedId] === 'more'}
                  >
                    <ThumbsUp size={16} />
                  </button>
                  <button
                    class="action-btn ranking-feedback"
                    title={`Less from ${ctx.feedMap().get(item.feedId)?.title ?? 'this feed'}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      void ctx.setFeedRankingFeedback(item.feedId, 'less');
                    }}
                    aria-label={`Less from ${ctx.feedMap().get(item.feedId)?.title ?? 'this feed'}`}
                    aria-pressed={ctx.settings().feedRankingFeedback?.[item.feedId] === 'less'}
                  >
                    <ThumbsDown size={16} />
                  </button>
                  <button
                    class="action-btn read-toggle"
                    title={item.read ? 'Mark unread' : 'Mark read'}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      void ctx.markReadAndSync(item, !item.read);
                    }}
                    aria-label={item.read ? 'Mark unread' : 'Mark read'}
                  >
                    {item.read ? <CircleCheckIcon /> : <CircleIcon />}
                  </button>
                  <button
                    class="action-btn star-toggle"
                    classList={{ starred: item.starred }}
                    title={item.starred ? 'Unstar' : 'Star'}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      void ctx.toggleStar(item);
                    }}
                    aria-label={item.starred ? 'Unstar' : 'Star'}
                  >
                    <Star size={16} fill={item.starred ? 'currentColor' : 'none'} />
                  </button>
                </div>
              </article>
            </div>
          )}
          </For>
        </Show>
      </div>
    </main>
  );
}

function asState<K extends RiverListState['kind']>(state: RiverListState, kind: K): Extract<RiverListState, { kind: K }> | false {
  return state.kind === kind ? (state as Extract<RiverListState, { kind: K }>) : false;
}

function FirstFetchFailed(props: { feedId: string; feedTitle: string; error: string }) {
  const ctx = useApp();
  return (
    <div class="empty-state">
      <div class="headline">Couldn’t fetch {props.feedTitle}</div>
      <p class="detail">{props.error}</p>
      <button
        class="btn subtle"
        disabled={ctx.fetching() > 0}
        aria-busy={ctx.fetching() > 0}
        onClick={() => void ctx.retryFeed(props.feedId)}
      >
        {ctx.fetching() > 0 ? 'Checking…' : 'Try again'}
      </button>
    </div>
  );
}

function LoadingMessage(props: { message: string }) {
  const [show, setShow] = createSignal(false);
  createEffect(() => {
    const t = setTimeout(() => setShow(true), 500);
    onCleanup(() => clearTimeout(t));
  });
  return (
    <div class="loading-message" classList={{ visible: show() }} role="status" aria-live="polite">
      {props.message}
    </div>
  );
}

function EmptyState() {
  const ctx = useApp();
  const [addingSamples, setAddingSamples] = createSignal(false);
  const [sampleError, setSampleError] = createSignal(false);
  const hasFeeds = ctx.feeds().length > 0;
  const caughtUp = () => {
    const scope = refreshTargetForSelection(ctx.feeds(), ctx.state.riverScope, ctx.state.activeTags);
    return ctx.state.readMode === 'unread' && ctx.hasScopedItems() && !Object.keys(ctx.feedErrors()).some((id) => scope.has(id));
  };

  if (!hasFeeds) {
    const sampleFeeds = [
      { url: 'https://hacks.mozilla.org/feed/', title: 'Mozilla Hacks', htmlUrl: 'https://hacks.mozilla.org/' },
      { url: 'https://www.nasa.gov/news-release/feed/', title: 'NASA News Releases', htmlUrl: 'https://www.nasa.gov/news-release/' },
    ];
    const addSampleFeeds = async () => {
      if (addingSamples()) return;
      setAddingSamples(true);
      setSampleError(false);
      try {
        for (const feed of sampleFeeds) {
          if (!ctx.feeds().some((existing) => existing.url === feed.url)) {
            await ctx.subscribeFeed(feed);
          }
        }
        ctx.setRiverScope(null);
        void ctx.refreshSelected();
      } catch {
        setSampleError(true);
      } finally {
        setAddingSamples(false);
      }
    };
    return (
      <div class="empty-state welcome">
        <div class="welcome-intro">
          <h1 class="welcome-title">A quiet place to read the web</h1>
          <p class="welcome-copy">Follow any site with a feed and read its new posts in one place. Your subscriptions stay in this browser; no account needed.</p>
        </div>
        <div class="welcome-start">
          <ul class="welcome-actions">
            <li>
              <button type="button" class="welcome-action primary" onClick={() => ctx.openModal({ kind: 'add-feed' })}>
                <Plus size={16} />
                <span class="welcome-action-label">Add a feed</span>
                <span class="welcome-action-note">Paste a site’s address</span>
              </button>
            </li>
            <li>
              <button type="button" class="welcome-action" aria-busy={addingSamples()} onClick={() => void addSampleFeeds()}>
                <Sparkles size={16} />
                <span class="welcome-action-label">{addingSamples() ? 'Adding sample feeds…' : 'Try sample feeds'}</span>
                <span class="welcome-action-note">Mozilla Hacks and NASA</span>
              </button>
            </li>
            <li>
              <button type="button" class="welcome-action" onClick={() => ctx.openSettings('subscriptions')}>
                <FileUp size={16} />
                <span class="welcome-action-label">Import OPML</span>
                <span class="welcome-action-note">From another reader</span>
              </button>
            </li>
          </ul>
          <Show when={sampleError()}><p class="welcome-error" role="status">A sample feed could not be added. Try again or add a feed manually.</p></Show>
          <p class="welcome-pair">
            Already use Lidora in another browser? <button type="button" class="welcome-link" onClick={() => ctx.openSettings('devices')}>Pair this one</button>
          </p>
          <p class="welcome-footer">
            Works offline · Full articles · Optional sync · <a href="/about">About Lidora</a>
          </p>
        </div>
      </div>
    );
  }

  if (ctx.state.starredOnly) {
    return (
      <div class="empty-state">
        <div class="headline">No starred items</div>
        <a class="link" onClick={() => ctx.toggleStarFilter()}>Disable star filter</a>
      </div>
    );
  }

  return (
    <Show when={caughtUp()} fallback={
    <div class="empty-state">
      <div class="headline">No items yet.</div>
      <button
        class="btn subtle"
        disabled={ctx.fetching() > 0}
        aria-busy={ctx.fetching() > 0}
        onClick={() => void ctx.refreshSelected()}
      >
        {ctx.fetching() > 0 ? 'Checking…' : 'Check for new items'}
      </button>
    </div>}>
      <div class="empty-state">
        <div class="headline">You’re caught up</div>
        <button class="btn subtle" onClick={() => void ctx.setReadMode('all')}>Show all articles</button>
      </div>
    </Show>
  );
}
