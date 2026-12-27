import { SWIPE, isVerticalDominant, swipeDirection } from './swipe';

/** Lets a leftward touch drag follow the finger and close the open drawer. */
export function startDrawerSwipe(event: PointerEvent, drawer: HTMLElement, close: () => void): void {
  if (event.pointerType !== 'touch' || !event.isPrimary || event.clientX < SWIPE.EDGE_ZONE) return;
  const source = event.currentTarget as HTMLElement;
  const startX = event.clientX;
  const startY = event.clientY;
  let active = false;

  const finish = () => {
    drawer.style.transition = '';
    drawer.style.transform = '';
    source.removeEventListener('pointermove', onMove);
    source.removeEventListener('pointerup', onEnd);
    source.removeEventListener('pointercancel', finish);
  };
  const onMove = (move: PointerEvent) => {
    if (move.pointerId !== event.pointerId) return;
    const dx = move.clientX - startX;
    if (!active) {
      if (isVerticalDominant(dx, move.clientY - startY)) { finish(); return; }
      if (dx > -SWIPE.DEAD_ZONE) return;
      active = true;
      drawer.style.transition = 'none';
    }
    drawer.style.transform = `translateX(${Math.min(0, dx)}px)`;
  };
  const onEnd = (end: PointerEvent) => {
    if (end.pointerId !== event.pointerId) return;
    if (active && swipeDirection(end.clientX - startX) === 1) close();
    finish();
  };
  source.addEventListener('pointermove', onMove);
  source.addEventListener('pointerup', onEnd);
  source.addEventListener('pointercancel', finish);
}
