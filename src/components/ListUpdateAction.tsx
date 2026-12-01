import { Show } from 'solid-js';
import { useApp } from '../state';
import { arrivalsAriaLabel, arrivalsLabel } from '../arrivalsAbove';

export function ListUpdateAction() {
  const ctx = useApp();
  return (
    <>
      <Show when={ctx.pendingUpdateLabel()}>
        {(label) => <button type="button" class="library-update-action" aria-label={`${label()}, apply the latest article list`} onClick={() => void ctx.showPendingUpdates()}>{label()}</button>}
      </Show>
      <Show when={ctx.arrivalsAbove() > 0}>
        <button type="button" class="library-update-action" aria-label={arrivalsAriaLabel(ctx.arrivalsAbove())} onClick={() => ctx.goToArrivalsAbove()}>{arrivalsLabel(ctx.arrivalsAbove())}</button>
      </Show>
    </>
  );
}
