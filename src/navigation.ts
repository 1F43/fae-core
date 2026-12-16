/** Calculates keyboard navigation direction and target indexes. */

export function navigationKey(key: string, vertical: boolean, rtl = false) {
  if (vertical) {
    if (key === 'ArrowDown') return 'ArrowRight';
    if (key === 'ArrowUp') return 'ArrowLeft';
    if (key === 'ArrowRight' || key === 'ArrowLeft') return '';
  } else if (rtl) {
    if (key === 'ArrowRight') return 'ArrowLeft';
    if (key === 'ArrowLeft') return 'ArrowRight';
  }
  return key;
}

export function navigationIndex(key: string, current: number, count: number, wrap = true) {
  if (!count) return;
  if (current < 0 && key === 'ArrowLeft') return count - 1;
  if (!wrap && ((key === 'ArrowLeft' && current === 0) || (key === 'ArrowRight' && current === count - 1)))
    return current;
  switch (key) {
    case 'ArrowLeft': return (current + count - 1) % count;
    case 'ArrowRight': return (current + 1) % count;
    case 'Home': return 0;
    case 'End': return count - 1;
  }
}

export function verticalIndex(key: string, current: number, count: number, wrap = true) {
  return navigationIndex(navigationKey(key, true), current, count, wrap);
}
