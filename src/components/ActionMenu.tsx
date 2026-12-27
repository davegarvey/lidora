import { For, Show, createSignal, onCleanup, type Component } from 'solid-js';
import { useBackToClose } from '../overlayHistory';

export interface MenuAction {
  label: string;
  icon: Component<{ size?: number }>;
  value?: string;
  pressed?: boolean;
  disabled?: boolean;
  separated?: boolean;
  onSelect: () => void;
}

export function ActionMenu(props: {
  label: string;
  buttonClass: string;
  icon: Component<{ size?: number }>;
  iconSize: number;
  text?: string;
  actions: MenuAction[];
}) {
  const [open, setOpen] = createSignal(false);
  let button: HTMLButtonElement | undefined;
  let dialog: HTMLDialogElement | undefined;

  const show = () => {
    if (!button || !dialog) return;
    const bounds = button.getBoundingClientRect();
    dialog.style.setProperty('--menu-top', `${bounds.bottom + 4}px`);
    dialog.style.setProperty('--menu-right', `${Math.max(8, window.innerWidth - bounds.right)}px`);
    dialog.showModal();
    setOpen(true);
  };

  const hide = () => {
    setOpen(false);
    dialog?.close();
  };

  useBackToClose(open, hide);
  onCleanup(() => { if (dialog?.open) dialog.close(); });

  return (
    <>
      <button
        type="button"
        ref={button}
        class={props.buttonClass}
        title={props.label}
        aria-label={props.label}
        aria-haspopup="dialog"
        aria-expanded={open()}
        onClick={show}
      >
        <props.icon size={props.iconSize} />
        <Show when={props.text}><span>{props.text}</span></Show>
      </button>
      <dialog
        ref={dialog}
        class="action-menu"
        aria-label={props.label}
        onClose={() => setOpen(false)}
        onClick={(event) => { if (event.target === dialog) hide(); }}
      >
        <div class="action-menu-list">
          <For each={props.actions}>
            {(action) => (<>
              <Show when={action.separated}><hr /></Show>
              <button
                type="button"
                class="action-menu-item"
                aria-pressed={action.pressed}
                disabled={action.disabled}
                onClick={() => {
                  hide();
                  action.onSelect();
                }}
              >
                <action.icon size={20} />
                <span>{action.label}</span>
                <Show when={action.value}><span class="action-menu-value">{action.value}</span></Show>
              </button>
            </>)}
          </For>
        </div>
      </dialog>
    </>
  );
}
