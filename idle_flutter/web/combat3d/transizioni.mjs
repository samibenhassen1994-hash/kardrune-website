// Call with the existing .adventure-transition element and either 'entry' or 'extraction'.
// Promise resolves after the configured animation duration. No game logic or asset loading is performed.
const running = new WeakSet();
export function playAdventureTransition(element, type) {
  if (!(element instanceof HTMLElement) || !element.classList.contains('adventure-transition')) {
    return Promise.reject(new TypeError('Expected an .adventure-transition element'));
  }
  if (type !== 'entry' && type !== 'extraction') return Promise.reject(new TypeError('Type must be entry or extraction'));
  if (running.has(element)) return Promise.reject(new Error('A transition is already running'));
  running.add(element);
  const duration = type === 'entry' ? 2000 : 3000;
  element.classList.remove('is-entry', 'is-extraction', 'is-playing');
  element.classList.add(type === 'entry' ? 'is-entry' : 'is-extraction');
  element.setAttribute('aria-hidden', 'false');
  // Force one style calculation so repeated plays reliably restart CSS animations.
  void element.offsetWidth;
  element.classList.add('is-playing');
  element.dispatchEvent(new CustomEvent('adventure-transition-start', { detail: { type, duration } }));
  return new Promise(resolve => {
    window.setTimeout(() => {
      element.classList.remove('is-playing', 'is-entry', 'is-extraction');
      element.setAttribute('aria-hidden', 'true');
      running.delete(element);
      element.dispatchEvent(new CustomEvent('adventure-transition-end', { detail: { type, duration } }));
      resolve();
    }, duration);
  });
}
