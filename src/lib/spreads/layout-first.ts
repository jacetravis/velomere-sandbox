/** Placement bounds for a layout drawn before it is named. This does not write. */

export const LAYOUT_MIN = 0.08;
export const LAYOUT_MAX = 0.92;
export const LAYOUT_STEP = 0.04;

export function clampLayout(value: number) {
  if (!Number.isFinite(value)) return 0.5;
  const next = Math.min(LAYOUT_MAX, Math.max(LAYOUT_MIN, value));
  return Math.round(next * 1000) / 1000;
}

export function nudgeLayout(value: number, direction: -1 | 1) {
  return clampLayout(value + direction * LAYOUT_STEP);
}

export function nextLayoutPoint(index: number) {
  const column = index % 3;
  const row = Math.floor(index / 3) % 3;
  return {
    x: clampLayout(0.3 + column * 0.2),
    y: clampLayout(0.28 + row * 0.18),
  };
}

export function editorAddPoint(layoutFirst: boolean, count: number) {
  return layoutFirst ? nextLayoutPoint(count) : { x: 0.5, y: 0.5 };
}

/** Layout-first numbers stay on the board. An existing spread keeps the typed 0–1 value. */
export function editorNumber(layoutFirst: boolean, value: number) {
  return layoutFirst ? clampLayout(value) : value;
}
