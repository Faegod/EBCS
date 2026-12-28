// Mouse e toque no mesmo lugar: arrastar, tocar, aproximar com dois dedos.
export function gestures(el, { drag, pinch, tap }) {
  const on = new Map(); let moved = 0, many = false, button = 0;
  const mid = () => { const p = [...on.values()]; return p.length < 2 ? null : { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1 }; };
  el.addEventListener('pointerdown', e => { if (!on.size) { moved = 0; many = false; button = e.button; } on.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (on.size > 1) many = true; try { el.setPointerCapture(e.pointerId); } catch {} });
  el.addEventListener('pointermove', e => {
    const p = on.get(e.pointerId); if (!p) return; const a = mid(), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (on.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 5 && !many) drag(dx, dy, button, e); }
    else if (on.size === 2) { const b = mid(); pinch(b.d / a.d, b.x, b.y, b.x - a.x, b.y - a.y); }
  });
  el.addEventListener('pointerup', e => { if (on.has(e.pointerId) && on.size === 1 && moved <= 5 && !many && !button) tap(e); on.delete(e.pointerId); });
  for (const n of ['pointercancel', 'lostpointercapture']) el.addEventListener(n, e => on.delete(e.pointerId));
}
