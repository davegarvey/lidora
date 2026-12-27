import { createSignal, onCleanup, onMount } from 'solid-js';
import { RefreshCw } from 'lucide-solid';
import { useApp } from '../state';
import { PULL, pullDistance } from '../util/swipe';

export function PullToRefresh(props: { scroller: () => HTMLElement | undefined }) {
  const ctx = useApp();
  const [distance, setDistance] = createSignal(0);
  const [phase, setPhase] = createSignal<'idle' | 'pulling' | 'refreshing'>('idle');
  let holdTimeout: ReturnType<typeof setTimeout> | undefined;

  onMount(() => {
    const scroller = props.scroller();
    if (!scroller) return;
    let start: { x: number; y: number } | null = null;

    const reset = () => {
      start = null;
      if (phase() !== 'pulling') return;
      setPhase('idle');
      setDistance(0);
    };
    const onStart = (event: TouchEvent) => {
      reset();
      const touch = event.touches[0];
      if (event.touches.length !== 1 || scroller.scrollTop > 0 || ctx.feeds().length === 0 || phase() === 'refreshing') return;
      start = { x: touch.clientX, y: touch.clientY };
    };
    const onMove = (event: TouchEvent) => {
      if (!start) return;
      const touch = event.touches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (event.touches.length !== 1 || !event.cancelable) { reset(); return; }
      if (phase() !== 'pulling') {
        if (dx === 0 && dy === 0) return;
        if (dy <= Math.abs(dx)) { start = null; return; }
        setPhase('pulling');
      }
      event.preventDefault();
      setDistance(pullDistance(dy));
    };
    const onEnd = () => {
      if (phase() !== 'pulling' || distance() < PULL.COMMIT) { reset(); return; }
      start = null;
      setPhase('refreshing');
      setDistance(PULL.COMMIT);
      holdTimeout = setTimeout(() => {
        setPhase('idle');
        setDistance(0);
      }, PULL.HOLD_MS);
      void ctx.refreshSelected().catch(() => undefined);
    };
    scroller.addEventListener('touchstart', onStart, { passive: true });
    scroller.addEventListener('touchmove', onMove, { passive: false });
    scroller.addEventListener('touchend', onEnd);
    scroller.addEventListener('touchcancel', reset);
    onCleanup(() => {
      clearTimeout(holdTimeout);
      scroller.removeEventListener('touchstart', onStart);
      scroller.removeEventListener('touchmove', onMove);
      scroller.removeEventListener('touchend', onEnd);
      scroller.removeEventListener('touchcancel', reset);
    });
  });

  return (
    <div class="pull-refresh" data-phase={phase()} data-ready={distance() >= PULL.COMMIT || undefined} aria-hidden="true">
      <div class="pull-refresh-disc" style={{ transform: `translate(-50%, ${distance()}px)` }}>
        <span style={{ transform: `rotate(${distance() * 3}deg)` }}><RefreshCw size={20} /></span>
      </div>
    </div>
  );
}
