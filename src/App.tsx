import { createEffect, createSignal, onMount, onCleanup, Show, type JSX } from 'solid-js';
import { AppProvider, useApp } from './state';
import { hashId, historyState, isStatsPath, itemIdFromHistoryState, parseItemIdFromUrl, parseSettingsPath, sameListScope } from './routing';
import { createOverlayHistory, useBackToClose } from './overlayHistory';
import { startDrawerSwipe } from './util/drawerSwipe';
import { isNarrowViewport } from './desktopLayout';
import { navigateReaderByOffset } from './readerNavigation';
import { BottomBar } from './components/BottomBar';
import { Sidebar } from './components/Sidebar';
import { ArticleListPane } from './components/ArticleListPane';
import { ReadingView } from './components/ReadingView';
import { CommandPalette } from './components/CommandPalette';
import { AddFeedModal } from './components/AddFeedModal';
import { SettingsView } from './settings/SettingsView';
import { ShortcutsOverlay } from './components/ShortcutsOverlay';
import { ConfirmModal } from './components/ConfirmModal';
import { FeedEditorModal } from './components/FeedEditorModal';
import { Stats } from './components/Stats';
import { SIDEBAR_WIDTH_DEFAULT } from './db/types';
import { getItem } from './db/items';
import { readMigrationState, subscribeMigrationState } from './migration/source-lock';
import './styles.css';

function Shell() {
  const ctx = useApp();
  const [migrationState, setMigrationState] = createSignal(readMigrationState());

  createEffect(() => {
    const item = ctx.state.currentItem;
    if (ctx.state.view === 'reading' && item) {
      document.title = `${item.title} — Lidora`;
    } else {
      document.title = ctx.state.view === 'river' ? 'Lidora RSS Reader' : 'Lidora';
    }
  });

  const nav = (e: KeyboardEvent) => {
    if (document.querySelector('dialog.action-menu[open]')) return;
    // Don't intercept typing into inputs/textareas.
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      if (e.key === 'Escape' && ctx.state.modal.kind !== 'none' && ctx.state.modal.kind !== 'confirm') ctx.closeModal();
      return;
    }
    if (ctx.state.modal.kind !== 'none') {
      if (e.key === 'Escape' && ctx.state.modal.kind !== 'confirm') ctx.closeModal();
      return;
    }
    if (ctx.state.view === 'reading') {
      if (e.key === 'Escape') {
        e.preventDefault();
        ctx.closeReading();
      } else if (e.key === 's') {
        e.preventDefault();
        // Toggle the current item's star by clicking the star button.
        const btn = document.querySelector<HTMLButtonElement>('.reading-chrome .star');
        btn?.click();
      } else if (e.key === 'r') {
        e.preventDefault();
        void ctx.refreshSelected();
      } else if (e.key === 'j') {
        e.preventDefault();
        navigateReaderByOffset(ctx, 1);
      } else if (e.key === 'k') {
        e.preventDefault();
        navigateReaderByOffset(ctx, -1);
      } else if (e.key === 'o') {
        e.preventDefault();
        const item = ctx.state.currentItem;
        if (item?.link) window.open(item.link, '_blank', 'noopener,noreferrer');
      } else if (e.key === '?') {
        e.preventDefault();
        ctx.openModal({ kind: 'shortcuts' });
      }
      return;
    }
    if (ctx.state.view === 'settings') {
      if (e.key === 'Escape' && !document.querySelector('dialog[open], .scanner-overlay')) {
        e.preventDefault();
        ctx.closeSettings();
      }
      return;
    }
    if (ctx.state.view === 'stats') return;
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      ctx.openModal({ kind: 'palette' });
      return;
    }
    if (e.key === '/' ) {
      e.preventDefault();
      ctx.openModal({ kind: 'palette' });
      return;
    }
    if (e.key === 'r') {
      e.preventDefault();
      void ctx.refreshSelected();
      return;
    }
    if (e.key === '?' || (e.shiftKey && e.key === '/')) {
      if (e.key === '?') {
        e.preventDefault();
        ctx.openModal({ kind: 'shortcuts' });
      }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
      e.preventDefault();
      ctx.toggleSidebarDesktop();
      return;
    }
    const control = target?.closest<HTMLElement>('button, a[href], [role="button"]') ?? null;
    if (e.key === 'j' || e.key === 'ArrowDown') {
      e.preventDefault();
      control?.blur();
      ctx.jumpTo(1);
    } else if (e.key === 'k' || e.key === 'ArrowUp') {
      e.preventDefault();
      control?.blur();
      ctx.jumpTo(-1);
    } else if (e.key === 'Enter') {
      if (control) return;
      e.preventDefault();
      const items = ctx.items();
      const item = items[ctx.state.focusedIndex];
      if (item) void ctx.openItem(item);
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (migrationState() !== 'idle') return;
    nav(e);
  };
  useBackToClose(() => ctx.state.sidebarOpen, () => ctx.setState({ sidebarOpen: false }));
  useBackToClose(() => ctx.state.modal.kind !== 'none', () => {
    if (ctx.state.modal.kind === 'confirm') document.querySelector('.confirm-dialog')?.dispatchEvent(new Event('cancel', { cancelable: true }));
    else ctx.closeModal();
  });
  const handledByOverlay = createOverlayHistory({
    ready: ctx.hydrated,
    onList: () => ctx.state.view === 'river',
    scope: () => ({ feedId: ctx.state.riverScope, tags: [...ctx.state.activeTags] }),
  });
  const restoreListScope = () => {
    const saved = historyState().list;
    if (!saved || !isNarrowViewport() || sameListScope(saved, { feedId: ctx.state.riverScope, tags: ctx.state.activeTags })) return;
    const feed = ctx.feeds().find((entry) => entry.id === saved.feedId);
    ctx.setState({ riverScope: feed?.id ?? null, activeTags: saved.tags, focusedIndex: -1 });
    void ctx.saveSettingsPatch({ lastFeedUrl: feed?.url ?? null });
    void ctx.reloadItems();
  };
  const onPop = (event: PopStateEvent) => {
    if (handledByOverlay()) return;
    const path = window.location.pathname;
    const settingsRoute = parseSettingsPath(path, { sync: true, syncKey: true });
    if (settingsRoute) {
      ctx.setState({
        view: 'settings',
        settingsPath: settingsRoute.section,
        currentItem: null,
        sidebarOpen: false,
      });
    } else if (path === '/') {
      if (ctx.state.view === 'reading') void ctx.closeReading(true);
      else if (ctx.state.view === 'stats' || ctx.state.view === 'settings') ctx.setState({ view: 'river' });
      restoreListScope();
    } else if (isStatsPath(path)) {
      ctx.setState({
        view: 'stats',
        riverScope: null,
        activeTags: [],
        currentItem: null,
        sidebarOpen: false,
        focusedIndex: -1,
      });
    } else {
      const hash = parseItemIdFromUrl();
      if (hash) {
        const cached = ctx.items().find(i => hashId(i.id) === hash);
        const itemId = itemIdFromHistoryState(event.state, hash);
        void (async () => {
          const item = cached ?? (itemId ? await getItem(itemId) : undefined);
          if (item) await ctx.openItem(item, true);
        })();
      }
    }
  };
  onMount(() => {
    const unsubscribeMigration = subscribeMigrationState(setMigrationState);
    onCleanup(unsubscribeMigration);
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPop);

    if ('serviceWorker' in navigator) {
      // The first install also takes control; only a replaced version needs a reload.
      let controlled = navigator.serviceWorker.controller !== null;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        const replaced = controlled;
        controlled = true;
        if (replaced && ctx.state.view === 'river') {
          window.location.reload();
        }
      });

      navigator.serviceWorker.ready.then((reg) => {
        const swInterval = setInterval(() => {
          if (reg.installing || !navigator.onLine || document.visibilityState === 'hidden') return;
          void reg.update().catch(() => undefined);
        }, 3_600_000);
        onCleanup(() => clearInterval(swInterval));
      });
    }
  });
  onCleanup(() => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('popstate', onPop);
  });

  const onDrawerSwipe = (event: PointerEvent) => {
    const drawer = document.querySelector<HTMLElement>('.sidebar');
    if (drawer && ctx.state.sidebarOpen && isNarrowViewport()) startDrawerSwipe(event, drawer, () => ctx.setState({ sidebarOpen: false }));
  };

  const reading = () => ctx.state.view === 'reading';
  const stats = () => ctx.state.view === 'stats';
  const settingsOpen = () => ctx.state.view === 'settings';
  const noticeStack = () => ctx.state.view === 'river' && !ctx.state.sidebarOpen ? Number(Boolean(ctx.pendingUpdateLabel())) + Number(ctx.arrivalsAbove() > 0) : 0;
  const sidebarOpenAttr = () => String(ctx.state.sidebarOpen);

  return (
    <div
      class="app-shell"
      style={{
        '--sidebar-width': `${ctx.state.sidebarWidth ?? SIDEBAR_WIDTH_DEFAULT}px`,
        '--article-list-width': `${ctx.state.articleListWidth}px`,
      }}
      data-reading={String(reading())}
      data-focus-mode={String(ctx.state.focusMode)}
      data-sidebar-hidden={String(ctx.state.sidebarHiddenDesktop)}
      data-sidebar-open={sidebarOpenAttr()}
    >
      <Show when={migrationState() !== 'idle'}>
        <section class="migration-gate" role="status" aria-live="polite">
          <div>
            <h1>{migrationState() === 'complete' ? 'Your library is on Lidora' : 'Moving your library'}</h1>
            <p>{migrationState() === 'complete'
              ? 'This browser now uses Lidora. Your previous library remains saved here as a recovery copy.'
              : 'Keep this tab open while the transfer finishes. Other Lidora tabs are paused so your library stays consistent.'}</p>
            <Show when={migrationState() === 'complete'}>
              <a class="btn primary" href="https://lidora.app/">Open Lidora</a>
            </Show>
          </div>
        </section>
      </Show>
      <BottomBar />
      <span class="sr-only" role="status" aria-live="polite" aria-atomic="true">{ctx.pendingAnnouncement()}</span>
      <div class="refresh-notice" role="status" style={{ '--notice-stack': noticeStack() }}>
        <Show when={ctx.refreshNotice()}><p>{ctx.refreshNotice()}</p></Show>
      </div>
      <Sidebar onNavigate={() => ctx.setState({ sidebarOpen: false })} onSwipeStart={onDrawerSwipe} />
      <div
        class="sidebar-backdrop"
        onPointerDown={onDrawerSwipe}
        onClick={() => ctx.setState({ sidebarOpen: false })}
      />
      <Show when={!stats() && !settingsOpen()}>
        <ArticleListPane />
      </Show>
      <Show when={stats()}>
        <Stats />
      </Show>
      <Show when={settingsOpen()}>
        <SettingsView />
      </Show>
      <Show when={reading()}>
        <ReadingView />
      </Show>

      <Show when={ctx.state.modal.kind === 'palette'}>
        <Backdrop><CommandPalette /></Backdrop>
      </Show>
      <Show when={ctx.state.modal.kind === 'add-feed'}>
        <Backdrop><AddFeedModal /></Backdrop>
      </Show>
      <Show when={ctx.state.modal.kind === 'shortcuts'}>
        <Backdrop><ShortcutsOverlay /></Backdrop>
      </Show>
      <Show when={ctx.state.modal.kind === 'feed-editor'}>
        <Backdrop><FeedEditorModal /></Backdrop>
      </Show>
      <Show when={ctx.state.modal.kind === 'confirm'}>
        <ConfirmModal />
      </Show>
    </div>
  );
}

function Backdrop(props: { children: JSX.Element }) {
  const ctx = useApp();
  return (
    <div
      class="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) ctx.closeModal();
      }}
    >
      {props.children}
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
