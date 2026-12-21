// Small UI helpers: item icons, tooltips, time formatting.
export const ITEM_INFO = {
  pie: { name: 'Cream Pie', text: 'Throw it forward. It follows the road and homes in on whoever is just ahead. Hold brake to lob it backwards.' },
  cushion: { name: 'Whoopee Cushion', text: 'Drop it behind you. Anyone who drives over it gets launched with a very rude noise.' },
  pepper: { name: 'Hot Pepper', text: 'A fiery speed boost. Also blasts through grass and mud.' },
  shield: { name: 'Bubble Gum', text: 'A bubble that blocks the next pie or cushion. Lasts 9 seconds.' },
};

export const ICONS = {
  pie: `<svg viewBox="0 0 64 64"><ellipse cx="32" cy="40" rx="26" ry="12" fill="#b8742c" stroke="#000" stroke-width="3"/><ellipse cx="32" cy="35" rx="25" ry="10" fill="#d99a4a" stroke="#2a1840" stroke-width="3"/><path d="M10 33c2-10 12-14 22-14s20 4 22 14c-6 4-14 5-22 5s-16-1-22-5z" fill="#fff" stroke="#2a1840" stroke-width="3"/><circle cx="32" cy="18" r="5" fill="#e8203a" stroke="#2a1840" stroke-width="3"/></svg>`,
  cushion: `<svg viewBox="0 0 64 64"><ellipse cx="30" cy="38" rx="24" ry="14" fill="#ff6fae" stroke="#000" stroke-width="3"/><path d="M50 32l9-6 2 6-9 6z" fill="#e0458c" stroke="#2a1840" stroke-width="3"/><ellipse cx="26" cy="33" rx="10" ry="4" fill="#ffb3d4"/><path d="M50 18c4 2 6 5 6 8M46 14c6 2 10 7 10 12" stroke="#2a1840" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`,
  pepper: `<svg viewBox="0 0 64 64"><path d="M38 14c-4 0-6 3-6 6-14 4-22 18-24 34 10-4 30-12 34-28 2-6 2-12-4-12z" fill="#ff3a1a" stroke="#000" stroke-width="3" stroke-linejoin="round"/><path d="M34 20c0-6 4-10 10-10" stroke="#3a9a2a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M20 42c4-6 8-10 12-12" stroke="#ffb3a0" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`,
  shield: `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="25" fill="#ff9cd8" fill-opacity=".75" stroke="#000" stroke-width="3"/><ellipse cx="23" cy="22" rx="7" ry="4" fill="#fff" transform="rotate(-30 23 22)"/><circle cx="42" cy="44" r="3" fill="#fff"/></svg>`,
  roll: `<svg viewBox="0 0 64 64"><text x="32" y="46" text-anchor="middle" font-family="Russo One, Impact, sans-serif" font-size="44" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">?</text></svg>`,
};

export function fmtTime(t) {
  if (!Number.isFinite(t) || t < 0) return '–';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}
export const ordinal = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

// Tooltips: hover on desktop, press-and-hold on touch.
export function initTooltips() {
  const tip = document.getElementById('tooltip');
  let holdT = null, hideT = null, cur = null;
  const show = el => {
    const text = el.dataset.tip;
    if (!text) return;
    cur = el;
    tip.textContent = text;
    tip.classList.add('show');
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth, tht = tip.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.top - tht - 10;
    if (y < 6) y = r.bottom + 10;
    x = Math.max(6, Math.min(innerWidth - tw - 6, x));
    tip.style.left = x + 'px'; tip.style.top = Math.min(innerHeight - tht - 6, y) + 'px';
  };
  const hide = () => { tip.classList.remove('show'); cur = null; };
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest('[data-tip]');
    if (el && el !== cur) show(el);
    if (!el) hide();
  });
  document.addEventListener('pointerdown', e => {
    hide();
    if (e.pointerType !== 'touch') return;
    const el = e.target.closest('[data-tip]');
    if (!el) return;
    clearTimeout(holdT); clearTimeout(hideT);
    holdT = setTimeout(() => { show(el); el.dataset.held = '1'; hideT = setTimeout(hide, 2600); }, 480);
  });
  const cancel = () => clearTimeout(holdT);
  document.addEventListener('pointerup', cancel);
  document.addEventListener('pointercancel', cancel);
  // a long press shows the tip instead of clicking
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-held]');
    if (el) { delete el.dataset.held; e.stopPropagation(); e.preventDefault(); }
  }, true);
  addEventListener('scroll', hide, true);
}
