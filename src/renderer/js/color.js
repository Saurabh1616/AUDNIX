'use strict';

/**
 * Extracts a rich dominant accent color from an album cover image
 * and computes harmonious frosted-glass tint gradients.
 */
(function (global) {
  function hexToRgb(hex) {
    const clean = (hex || '').replace('#', '');
    if (clean.length !== 6) return { r: 217, g: 130, b: 59 };
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }

  function rgbToHex(r, g, b) {
    const to = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${to(r)}${to(g)}${to(b)}`;
  }

  function saturation(r, g, b) {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max === 0) return 0;
    return (max - min) / max;
  }

  function applyTheme(rgb, glassOpacity = 0.88) {
    const root = document.documentElement;
    const { r, g, b } = rgb;
    // Slightly brighten accent so sliders/bars pop on dark glass
    const boost = saturation(r, g, b) < 0.12 ? 1.15 : 1.28;
    const ar = Math.min(255, Math.round(r * boost + 28));
    const ag = Math.min(255, Math.round(g * boost + 22));
    const ab = Math.min(255, Math.round(b * boost + 18));

    root.style.setProperty('--accent', rgbToHex(ar, ag, ab));
    root.style.setProperty('--accent-r', String(ar));
    root.style.setProperty('--accent-g', String(ag));
    root.style.setProperty('--accent-b', String(ab));

    // Glass surface gradient derived from dominant cover hue
    const ta = `rgba(${Math.round(r * 0.62 + 12)}, ${Math.round(g * 0.56 + 10)}, ${Math.round(b * 0.62 + 14)}, ${Math.min(0.95, glassOpacity)})`;
    const tb = `rgba(${Math.round(r * 0.34 + 10)}, ${Math.round(g * 0.30 + 10)}, ${Math.round(b * 0.38 + 14)}, ${Math.min(0.96, glassOpacity + 0.05)})`;
    root.style.setProperty('--tint-a', ta);
    root.style.setProperty('--tint-b', tb);
  }

  function extractFromImage(imgUrl, fallbackHex = '#d9823b') {
    return new Promise((resolve) => {
      if (!imgUrl) return resolve(hexToRgb(fallbackHex));
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const size = 24;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, size, size);
          const { data } = ctx.getImageData(0, 0, size, size);

          let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const a = data[i + 3];
            if (a < 180) continue;
            const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            if (lum < 0.06 || lum > 0.94) continue;
            const sat = saturation(r, g, b);
            const weight = 0.25 + sat * 2.4;
            rSum += r * weight;
            gSum += g * weight;
            bSum += b * weight;
            wSum += weight;
          }
          if (wSum > 0) {
            resolve({
              r: Math.round(rSum / wSum),
              g: Math.round(gSum / wSum),
              b: Math.round(bSum / wSum),
            });
          } else {
            resolve(hexToRgb(fallbackHex));
          }
        } catch {
          resolve(hexToRgb(fallbackHex));
        }
      };
      img.onerror = () => resolve(hexToRgb(fallbackHex));
      img.src = imgUrl;
    });
  }

  global.AudnixColor = { hexToRgb, rgbToHex, applyTheme, extractFromImage };
})(window);
