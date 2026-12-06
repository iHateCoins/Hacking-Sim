// Touch keyboard policy is independent of touch-assistance preferences and window size.
export function explicitInputMode() {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}
export function focusForTyping(input, { explicit = false, touch = explicitInputMode() } = {}) {
  if (!input || (touch && !explicit)) return false;
  input.focus({ preventScroll: true });
  return true;
}
export function dismissTouchInput(root = document, touch = explicitInputMode()) {
  if (!touch) return false;
  const input = document.activeElement;
  if (!input || !root.contains(input) || !input.matches('input, textarea, [contenteditable="true"]')) return false;
  input.blur();
  return true;
}
