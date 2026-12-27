export function curveStrokeWidth(selected) {
  return selected ? 3.5 : 1;
}

// Only the Hub's embedded editors use the Mac appearance. Keep a directly
// opened lab's drawing, geometry and editing behaviour independent.
export const embeddedInHub = typeof window !== "undefined" && window.parent !== window
  && new URLSearchParams(window.location.search).get("hub") === "1";
export const curveSurface = embeddedInHub ? "#191b1c" : "#191c20";
export const hubPalette = Object.freeze(embeddedInHub ? {
  tick: "#c5d0dc",
  axis: "#35404a",
  reference: "#94a9b7",
  resonatorSpacing: "#c4a5ff",
  distance: "#ff7468",
  spread: "#f2bd52",
  density: "#a8d66d",
  deviation: "#f58d90",
  modulation: "#c4a5ff"
} : {});

export function paintHubPoint(ctx, x, y, color, selected) {
  ctx.save();
  if (selected) {
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.beginPath();
  ctx.arc(x, y, selected ? 4.5 : 3.8, 0, Math.PI * 2);
  ctx.fillStyle = selected ? color : "#151a20";
  ctx.strokeStyle = selected ? "#e5edf2" : color;
  ctx.lineWidth = 1.1;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Keep subdivisions aligned with the time scale as the editor resizes.
export const curveTimeDivisions = width => 4 * Math.max(1, Math.min(3, Math.floor(width / 328)));

// On phone widths use fewer labels so long timestamps do not collide.
export const waveformDivisions = width => width < 328
  ? Math.max(1, Math.floor(width / 82))
  : curveTimeDivisions(width);

export function drawHubGrid(ctx, left, top, width, height, {frequency = false} = {}) {
  const divisions = curveTimeDivisions(width);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
  function lines(minor, color) {
    const count = divisions * (minor ? 4 : 1);
    ctx.beginPath();
    for (let i = 1; i < count; i++) {
      if (minor && i % 4 === 0) continue;
      const x = left + width * i / count;
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + height);
    }
    // Logarithmic axes already draw lines at the actual frequency marks.
    if (!frequency) {
      const step = minor ? 32 : 128;
      for (let offset = step; offset < height; offset += step) {
        if (minor && offset % 128 === 0) continue;
        ctx.moveTo(left, top + offset);
        ctx.lineTo(left + width, top + offset);
      }
    }
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  lines(true, "rgba(160, 170, 182, .057)");
  lines(false, "rgba(160, 170, 182, .13)");
  ctx.restore();
}
