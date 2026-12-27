import {eraseAtPoint, eraseModifier} from "./curve-point-gesture.js";
import {embeddedInHub} from "./curve-stroke.js?v=hub-appearance1";

// All positions and distances are in canvas CSS pixels, including on Retina displays.
export function createCurveLabels(canvas, pointIndexAt) {
  let lines = [], reserved = [], selected, left, width, height;
  const labelBoxes = [];
  let hover = null, pending = null;

  function frame(name, bounds) {
    if (selected !== name) hover = null;
    selected = name;
    ({left, width, height} = bounds);
    lines = [];
    reserved = [];
    labelBoxes.length = 0;
  }
  function add(name, label, color, points, yAt) {
    lines.push({name, label, color, points, yAt});
  }
  function pick(event, includeActive = false) {
    if (event.pointerType === 'touch') return null;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left - left, y = event.clientY - rect.top;
    if (!(x >= 0 && x <= width && y >= 0 && y <= height)) return null;
    const active = lines.find(line => line.name === selected);
    if (active?.points.some(p => Math.hypot(x-p.x*width, y-active.yAt(p.x)) <= 12)) return includeActive ? {name:selected, x:Math.round(x+left)} : null;
    let best = 49, nearest = null;
    for (const line of lines) {
      let a = Math.max(0, x-8), ay = line.yAt(a/width);
      const end = Math.min(width, x+8);
      while (a < end) {
        const b = Math.min(a+3,end), by = line.yAt(b/width);
        const dx = b-a, dy = by-ay;
        const t = Math.max(0,Math.min(1,((x-a)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
        const d = (x-a-t*dx)**2 + (y-ay-t*dy)**2;
        if (line === active && d <= 2.25**2) return includeActive ? {name:selected, x:Math.round(x+left)} : null;
        if (d < best || (d === best && line === active)) {best=d; nearest=line;}
        a=b; ay=by;
      }
    }
    return nearest && (includeActive || nearest !== active) ? {name:nearest.name, x:Math.round(x+left)} : null;
  }
  function paint(ctx, dragging, tooltip) {
    const active = lines.find(line => line.name === selected);
    if (embeddedInHub) {
      // Expose the drawn curve to the Inspector without duplicating its palette.
      const {color = "", label = ""} = active ?? {};
      if (canvas.dataset.activeColor !== color) canvas.dataset.activeColor = color;
      if (canvas.dataset.activeLabel !== label) canvas.dataset.activeLabel = label;
    }
    if (!active) return;
    if (tooltip) reserved.push(tooltip);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.font = embeddedInHub ? '600 12px system-ui, sans-serif' : '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    function label(line, fraction) {
      const w = Math.ceil(ctx.measureText(line.label).width) + (embeddedInHub ? 8 : 12);
      const h = embeddedInHub ? 20 : 19;
      const lineY=line.yAt(fraction);
      // Leave the first editing handle clear at every zoom level.
      const preferredX=line===active ? left+12 : left+width*fraction-w/2;
      const x=Math.max(left+3,Math.min(left+width-w-3,preferredX));
      let best;
      // At high zoom a nearby point and its value tooltip can occupy both
      // normal rows. Search farther only when the label would cover a handle.
      const step = h + 6;
      const rows = embeddedInHub ? Math.ceil(height / step) : 2;
      for (let i = 0; i < rows * 2; i++) {
        if (i === 4 && best && best.cost < 2) break;
        const offset = (Math.floor(i / 2) + 1) * step;
        const y = lineY + (i % 2 ? offset - h : -offset);
        if (y<3 || y+h>height-3 || reserved.some(r=>x<r.x+r.width+3 && x+w+3>r.x && y<r.y+r.height+3 && y+h+3>r.y)) continue;
        const overPoint=active.points.some(p=>{
          const px=left+p.x*width, py=active.yAt(p.x);
          return px>=x-9 && px<=x+w+9 && py>=y-9 && py<=y+h+9;
        });
        const overLine=lines.some(other=>{
          const start=other.yAt((x-left)/width), mid=other.yAt((x+w/2-left)/width), end=other.yAt((x+w-left)/width);
          return Math.min(start,mid,end)<=y+h+2 && Math.max(start,mid,end)>=y-2;
        });
        const cost=Number(overPoint)*2+Number(overLine);
        if (!best || cost<best.cost) best={x,y,cost};
        if (!cost) break;
      }
      if (!best) {
        if (line!==active) return;
        best={x,y:Math.max(3,Math.min(height-h-3,lineY-h-6))};
      }
      const box = {x:best.x, y:best.y, width:w, height:h};
      if (embeddedInHub) {
        labelBoxes.push(box);
        ctx.fillStyle = '#191e24';
        ctx.fillRect(best.x, best.y, w, h);
      } else {
        ctx.beginPath();ctx.roundRect(best.x,best.y,w,h,4);
        ctx.fillStyle='#20242b';ctx.fill();ctx.strokeStyle=line.color;ctx.lineWidth=1;ctx.stroke();
      }
      ctx.fillStyle=line.color;ctx.fillText(line.label,best.x+w/2,best.y+h/2);
      reserved.push(box);
    }
    label(active, 0);
    const other=hover && lines.find(line=>line.name===hover.name);
    if (other && other!==active && !dragging && !pending) label(other,(hover.x-left)/width);
    ctx.restore();
  }
  function updateHover(event) {
    const next=event ? pick(event) : null;
    const changed=next?.name!==hover?.name || next?.x!==hover?.x;
    hover=next;
    return changed;
  }
  function cancel() {
    const down=pending; pending=null; hover=null;
    if (down && canvas.hasPointerCapture(down.pointerId)) canvas.releasePointerCapture(down.pointerId);
  }
  function waitForDrag(event) {
    event.preventDefault();
    pending=event;
    canvas.setPointerCapture(event.pointerId);
    return true;
  }
  function choose(event,tool,activate,includeActive = false) {
    if (pending) return true;
    hover=null;
    if (event.button !== 0) return false;
    if (embeddedInHub) {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left, y = event.clientY - rect.top;
      // Axis clicks must not clamp to time zero. Preserve the handle's left edge.
      if (x < left - 10) return true;
      const index = selected ? pointIndexAt(event) : -1;
      if (index >= 0 && !includeActive) {
        // A handle remains reachable even if a crowded label overlaps it.
        if (eraseAtPoint(tool, event[eraseModifier], index)) return false;
        return waitForDrag(event);
      }
      if (index < 0 && (x < left || x > left + width)) return true;
      // Block labels only, not the point value tooltips that also reserve space.
      if (labelBoxes.some(box => x >= box.x && x < box.x + box.width &&
          y >= box.y && y < box.y + box.height)) return true;
    }
    if (tool!=='pen' || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return false;
    const target=pick(event, includeActive);
    if (!target) return false;
    activate(target.name);
    return waitForDrag(event);
  }
  function move(event,begin) {
    if (!pending) return false;
    if (event.pointerId!==pending.pointerId || Math.hypot(event.clientX-pending.clientX,event.clientY-pending.clientY)<3) return true;
    const down=pending;pending=null;
    begin(down);
    return false;
  }
  function end(event) {
    if (!pending || event.pointerId!==pending.pointerId) return false;
    cancel();return true;
  }
  canvas.addEventListener('lostpointercapture',end);
  canvas.addEventListener('pointercancel',end);
  window.addEventListener('blur',cancel);
  window.addEventListener('keydown',event=>{if(event.key==='Escape' && pending) cancel();});
  return {frame,add,paint,reserve(box) { reserved.push(box); },updateHover,choose,move,end,cancel, get hovered() { return hover; }};
}
