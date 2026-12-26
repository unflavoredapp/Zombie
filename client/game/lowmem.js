// A phone, a tablet, an iPad, or a machine that reports little memory. Safari drops a tab that climbs past its
// budget, and the page comes back as a reload. These devices stay on the low drawing budget.
import { touchDevice, touchMode } from './touchmode.js';

export function constrainedDevice() {
  try {
    if (touchMode() || touchDevice()) return true;
    if (new URLSearchParams(location.search).get('touch') === '1') return true;
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(ua)) return true;
    // iPadOS reports itself as a Mac, and still has a touch screen
    if (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) return true;
    const mem = navigator.deviceMemory;
    if (typeof mem === 'number' && mem > 0 && mem <= 4) return true;
  } catch {}
  return false;
}
