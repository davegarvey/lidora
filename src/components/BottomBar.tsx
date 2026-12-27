import { Show } from 'solid-js';
import { ChartNoAxesCombined, CircleDot, Lightbulb, MoreHorizontal, Newspaper, PanelLeft, Plus, RefreshCw, Search, Settings, Star } from 'lucide-solid';
import { useApp } from '../state';
import { pushEntry } from '../routing';
import { refreshActionLabel } from '../feeds/scope';
import { ActionMenu, type MenuAction } from './ActionMenu';
import { LibraryActivity } from './LibraryActivity';
import { ListUpdateAction } from './ListUpdateAction';

export function BottomBar() {
  const ctx = useApp();
  const open = () => ctx.state.sidebarOpen;
  const inList = () => ctx.state.view === 'river' || ctx.state.view === 'reading';
  const hasFeeds = () => ctx.feeds().length > 0;
  const unreadOnly = () => ctx.state.readMode === 'unread';
  const forYou = () => ctx.settings().articleOrder === 'for-you';
  const refreshing = () => ctx.fetching() > 0;
  const closeDrawer = () => ctx.setState({ sidebarOpen: false });

  const showArticles = () => {
    pushEntry(null, '/');
    ctx.setState({ view: 'river', settingsPath: null, sidebarOpen: false });
  };

  const actions = (): MenuAction[] => [
    ...(hasFeeds() ? [
      {
        label: 'Article order',
        icon: Lightbulb,
        value: forYou() ? 'For you' : 'Latest',
        onSelect: () => void ctx.setArticleOrder(forYou() ? 'latest' : 'for-you'),
      },
      {
        label: refreshing() ? 'Refreshing…' : refreshActionLabel(ctx.state.riverScope, ctx.state.activeTags),
        icon: RefreshCw,
        disabled: refreshing(),
        onSelect: () => void ctx.refreshSelected(),
      },
    ] : []),
    { label: 'Add feed', icon: Plus, onSelect: () => ctx.openModal({ kind: 'add-feed' }) },
    { label: 'Stats', icon: ChartNoAxesCombined, separated: true, onSelect: () => { closeDrawer(); ctx.openStats(); } },
    { label: 'Settings', icon: Settings, onSelect: () => { closeDrawer(); ctx.openSettings(); } },
  ];

  return (
    <>
      <Show when={ctx.state.view === 'river' && !open()}>
        <div class="list-update-float mobile-only"><ListUpdateAction /></div>
      </Show>
      <nav class="bottom-bar mobile-only" aria-label="App controls">
        <LibraryActivity />
        <button
          type="button"
          class="bottom-bar-item"
          classList={{ active: open() }}
          aria-label={open() ? 'Close feeds sidebar' : 'Open feeds sidebar'}
          aria-expanded={open()}
          onClick={() => ctx.toggleSidebar()}
        >
          <PanelLeft size={24} />
          <span>Feeds</span>
        </button>
        <Show when={inList()} fallback={
          <button type="button" class="bottom-bar-item" onClick={showArticles}>
            <Newspaper size={24} />
            <span>Articles</span>
          </button>
        }>
          <Show when={hasFeeds()}>
            <button
              type="button"
              class="bottom-bar-item"
              classList={{ active: unreadOnly() && !ctx.state.starredOnly }}
              aria-label="Show unread only"
              aria-pressed={unreadOnly()}
              disabled={ctx.state.starredOnly}
              onClick={() => { closeDrawer(); void ctx.setReadMode(unreadOnly() ? 'all' : 'unread'); }}
            >
              <CircleDot size={24} />
              <span>Unread</span>
            </button>
            <button
              type="button"
              class="bottom-bar-item"
              classList={{ active: ctx.state.starredOnly }}
              aria-label="Show starred only"
              aria-pressed={ctx.state.starredOnly}
              onClick={() => { closeDrawer(); ctx.toggleStarFilter(); }}
            >
              <Star size={24} fill={ctx.state.starredOnly ? 'currentColor' : 'none'} />
              <span>Starred</span>
            </button>
          </Show>
        </Show>
        <button type="button" class="bottom-bar-item" onClick={() => ctx.openModal({ kind: 'palette' })}>
          <Search size={24} />
          <span>Search</span>
        </button>
        <ActionMenu label="More" text="More" buttonClass="bottom-bar-item" icon={MoreHorizontal} iconSize={24} actions={actions()} />
      </nav>
    </>
  );
}
