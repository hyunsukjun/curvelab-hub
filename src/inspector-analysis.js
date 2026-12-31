// A fixed number of log-frequency snapshots keeps inspection independent of file duration.
const size = 4096, bins = 192, columns = 160;
const colors = ['#191b1c','#263258','#345fa9','#269dd3','#37d3bd','#a2e585','#ffe183','#ff9458'];
const scale = (hz) => Math.log(hz / 35) / Math.log(18000 / 35);
const level = (db) => Math.min(1, Math.max(0, (db + 96) / 96));
const label = (hz) => hz < 1000 ? hz : hz / 1000 + 'k';

function plot(canvas, vertical) {
  const {width, height} = canvas.getBoundingClientRect();
  if (width < 50 || height < 50) return null;
  const pixel = Math.min(devicePixelRatio || 1, 3);
  const w = Math.round(width * pixel), h = Math.round(height * pixel);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(pixel, 0, 0, pixel, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.font = '11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#b8c9d8';
  ctx.strokeStyle = '#41474999';
  ctx.lineWidth = .7;
  const left = vertical ? 29 : 6, right = width - 6, bottom = height - 18;
  const x = f => left + (right - left) * f;
  const y = f => bottom - (bottom - 6) * f;
  const grid = (values, horizontal) => {
    ctx.beginPath();
    for (const [fraction, text] of values) {
      if (horizontal) {
        ctx.moveTo(left, y(fraction));
        ctx.lineTo(right, y(fraction));
        ctx.textAlign = 'left';
        ctx.fillText(text, 5, y(fraction));
      } else {
        ctx.moveTo(x(fraction), 6);
        ctx.lineTo(x(fraction), bottom);
        ctx.textAlign = fraction === 0 ? 'left' : fraction === 1 ? 'right' : 'center';
        ctx.fillText(text, x(fraction), height - 8);
      }
    }
    ctx.stroke();
  };
  return {ctx, x, y, grid};
}

function drawSpectrum(canvas, levels, gain) {
  const axes = plot(canvas, false);
  if (!axes) return;
  const {ctx, x, y, grid} = axes;
  grid([35,200,1000,4000,18000].map(hz => [scale(hz),label(hz)]), false);
  grid([-20,-50,-80].map(db => [level(db),db]), true);
  if (!levels) return;
  const stroke = ctx.createLinearGradient(0,y(0),0,y(1));
  colors.forEach((color, i) => stroke.addColorStop(i / (colors.length - 1),color));
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < levels.length; i++) ctx.lineTo(x(i / (bins - 1)), y(level(levels[i] + gain)));
  ctx.stroke();
}

function heatMap() {
  const buffer = document.createElement('canvas');
  buffer.width = columns;
  buffer.height = bins;
  const ctx = buffer.getContext('2d');
  const palette = ctx.createLinearGradient(0,0,columns,0);
  colors.forEach((color, i) => palette.addColorStop(i / (colors.length - 1),color));
  ctx.fillStyle = palette;
  ctx.fillRect(0,0,columns,1);
  const ramp = new Uint32Array(ctx.getImageData(0,0,columns,1).data.buffer);
  const image = ctx.createImageData(columns,bins);
  const pixels = new Uint32Array(image.data.buffer);
  return (canvas, samples, gain, duration) => {
    if (samples) {
      for (let i = 0; i < columns; i++) {
        for (let j = 0; j < bins; j++) {
          pixels[(bins - 1 - j) * columns + i] = ramp[Math.round(level(samples[i*bins+j] + gain) * (columns-1))];
        }
      }
      ctx.putImageData(image,0,0);
    }
    const axes = canvas && plot(canvas, true);
    if (!axes) return samples ? buffer : null;
    const {ctx: target, x, y, grid} = axes;
    if (samples) target.drawImage(buffer,x(0),y(1),x(1)-x(0),y(0)-y(1));
    grid([35,400,1000,4000,18000].map(hz => [scale(hz),label(hz)]), true);
    grid([0,.5,1].map(f => [f, (duration*f).toFixed(duration < 10 ? 3 : 1)+'s']), false);
    return samples ? buffer : null;
  };
}

export function connectAnalysis(inspector, refresh, outputView) {
  const spectrum = inspector.querySelector('#spectrum');
  const sonogram = inspector.querySelector('#sonogram');
  const cursor = inspector.querySelector('#sonogram-position');
  const captions = inspector.querySelectorAll('.analysis-source');
  const spectrumPanel = spectrum.closest('details'), sonogramPanel = sonogram.closest('details');
  let worker, packet, levels, image, paintMap, timer, mapReady, busy, failed;
  let revision = 0, db = 0, seconds = 0, lastFrame = -1, column = 0, lastRequest = 0;
  const duration = () => packet ? packet.channels[0].length / packet.sampleRate : 0;
  const showSpectrum = () => !inspector.hidden && spectrumPanel.open;
  const showMap = () => !inspector.hidden && sonogramPanel.open;
  let outputRequested = false;
  function paint() {
    if (document.hidden) return;
    if (showSpectrum()) drawSpectrum(spectrum,levels,db);
    if (showMap() || outputRequested) {
      const buffer = (paintMap ??= heatMap())(showMap() ? sonogram : null,column === columns ? image : null,db,duration());
      if (outputRequested) outputView.draw(packet, buffer);
    }
  }
  const observer = new ResizeObserver(paint);
  observer.observe(spectrum);
  observer.observe(sonogram);
  function reset() {
    revision++;
    clearTimeout(timer);
    mapReady = false;
    levels = image = null;
    lastFrame = -1;
    column = 0;
    packet = null;
    cursor.hidden = true;
  }
  function stop() {
    if (!worker && !packet) return;
    reset();
    worker?.terminate();
    worker = null;
    busy = false;
  }
  function caption(text) {
    for (const node of captions) if (node.textContent !== text) node.textContent = text;
  }
  function unavailable() {
    failed = true;
    outputView.unavailable();
    stop();
    paint();
    caption('Analysis unavailable');
  }
  function receive({data}) {
    busy = false;
    if (data.revision === revision) {
      if (data.start === -1) {
        levels = data.levels;
        if (showSpectrum()) drawSpectrum(spectrum,levels,db);
      } else {
        image.set(data.levels, data.start * bins);
        column += data.levels.length / bins;
        if (column === columns) paint();
      }
    }
    request();
  }
  function request() {
    if (busy || !packet || document.hidden) return;
    const channels = packet.channels.length;
    const length = packet.channels[0].length;
    const frame = Math.round(seconds * packet.sampleRate);
    const live = showSpectrum() && lastFrame !== frame && (lastFrame < 0 || performance.now()-lastRequest >= 80);
    if (!live && (!(showMap() || outputRequested) || !mapReady || column === columns)) return;
    const count = live ? 1 : Math.min(columns - column, Math.floor(24 / channels));
    const samples = new Float32Array(count * channels * size);
    // Only one batch in flight. Prioritise live Spectrum over Sonogram columns.
    for (let i = 0; i < count; i++) {
      const center = live ? frame : Math.round((column+i+.5) * length / columns);
      const start = Math.max(0,Math.min(length-size,center-size/2));
      for (let ch = 0; ch < channels; ch++) {
        samples.set(packet.channels[ch].subarray(start,start+size),(i*channels+ch)*size);
      }
    }
    if (live) { lastFrame = frame; lastRequest = performance.now(); }
    else image ??= new Float32Array(columns*bins);
    busy = true;
    worker.postMessage({revision, start: live ? -1 : column, count, channels, samples, frames: Math.min(length,size)},[samples.buffer]);
  }
  for (const panel of [spectrumPanel,sonogramPanel]) panel.addEventListener('toggle', refresh);
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : refresh());
  window.addEventListener('pagehide',stop);
  return (next, time, gain, source) => {
    const requested = source === 'Output' && outputView.visible();
    const modeChange = requested !== outputRequested;
    outputRequested = requested;
    if (failed || document.hidden || !(showSpectrum() || showMap() || outputRequested)) return stop();
    if (!next?.channels[0]?.length) {
      if (packet) { stop(); paint(); }
      caption('No audio');
      return;
    }
    if (!worker) {
      try {
        worker = new Worker(new URL('./inspector-worker.js?v=web-mac138', import.meta.url),{type:'module'});
        worker.onmessage = receive;
        worker.onerror = unavailable;
      } catch { return unavailable(); }
    }
    const changed = packet !== next;
    if (changed) {
      reset();
      packet = next;
      // Do not analyse the entire overview while a live edit is replacing the output.
      timer = setTimeout(() => { mapReady = true; request(); }, 180);
    }
    const nextDb = 20 * Math.log10(Math.max(1e-9,gain));
    if (changed || modeChange || db !== nextDb) { db = nextDb; paint(); }
    const n = next.channels.length;
    caption(source + ' · ' + (n === 1 ? 'Mono' : n+' ch peak'));
    seconds = Math.max(0,Math.min(time || 0,duration()));
    cursor.hidden = !showMap();
    if (!cursor.hidden) cursor.style.left = 'calc(29px + (100% - 35px) * ' + (seconds / duration()) + ')';
    request();
  };
}
