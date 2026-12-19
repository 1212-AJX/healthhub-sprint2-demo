// Icon helper — all glyphs come from the hidden SVG sprite (`sprite.js`).
import { SPRITE } from './sprite.js';

export { SPRITE };

export function ensureSprite() {
  if (document.getElementById('ui-sprite')) return;
  const host = document.createElement('div');
  host.id = 'ui-sprite';
  host.setAttribute('aria-hidden', 'true');
  host.innerHTML = SPRITE;
  document.body.prepend(host);
}

/** <svg class="ic"><use href="#i-{name}"/></svg> */
export function icon(name, cls = 'ic') {
  return `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}
