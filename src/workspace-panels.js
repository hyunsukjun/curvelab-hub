import {connectAnalysis} from './inspector-analysis.js?v=web-mac138';
import {lanePaint, requestOutputTones} from './output-tones.js?v=graphite68-1';
import {paintWaveTimeLabels} from '../labs/audio/src/waveform-view.js?v=web-wave138';
import {waveformDivisions} from './curve-stroke.js?v=hub-appearance1';
import {stageName} from './history-ui.js?v=web-mac138';

const $ = id => document.getElementById(id);
const inspectorDetails = {
  Timbre: [['Parameter ranges', '#parameterLegend']],
  Space: [['WAV layout', '#spatialModeLabel'], ['Rotation', '#motionReadout'], ['Reverb amount', '#reverbAmountValue']],
  Granular: [['Source Window', '#sourceWindowReadout']],
  Spectral: [['Parameter range', '#curveLegend']],
  Oscillator: [['Analysis source', '#resynthesisSource'], ['Modulation frequency', '#modulationFrequencyInfo'], ['Modulation amount', '#modulationAmountInfo']]
};

export function connectWorkspacePanels({layout, refresh, prepareResult}) {
  const inputFold = $('input-fold');
  const chainFold = $('chain-fold');
  const resultFold = $('result-fold');
  const resultWave = $('result-wave');
  const previewButton = $('result-preview');
  const inspectorToggle = $('inspect-toggle');
  const inspector = $('inspector');
  const canvas = $('output-wave');
  const context = canvas.getContext('2d');
  const mode = $('result-mode');
  let sonogram = false, analysisFailed = false, map = null;
  const updateAnalysis = connectAnalysis(inspector, refresh, {
    visible: () => sonogram && !resultWave.hidden,
    draw(packet, buffer) {
      if (packet !== result) return;
      map = buffer;
      queuePaint();
    },
    unavailable() {
      analysisFailed = true;
      mode.hidden = true;
      setMode(false);
    }
  });
  function setMode(enabled) {
    sonogram = enabled;
    mode.textContent = enabled ? 'Sonogram' : 'Waveform';
    mode.setAttribute('aria-pressed', String(enabled));
    map = null;
    refresh();
    queuePaint();
  }
  mode.onclick = () => setMode(!sonogram);
  let resultOpen = true;
  let chainOpen = true;
  let result, envelope, envelopePacket, pendingPacket;
  let tones, cancelTones;
  let visibleGain = 1;
  let cursorSeconds = 0;
  let paintFrame = 0;
  let inspectorText = '';

  inputFold.onclick = () => {
    const collapse = !$('input-body').hidden;
    const tools = $('shared-drawing-tools');
    const curveHost = $('curve-drawing-tools');
    if (collapse) {
      curveHost.append(tools);
      curveHost.hidden = false;
    } else {
      $('input-actions').prepend(tools);
      curveHost.hidden = true;
    }
    $('input-body').hidden = collapse;
    $('input-actions').hidden = collapse;
    $('split').hidden = collapse;
    inputFold.setAttribute('aria-expanded', String(!collapse));
    layout();
  };

  function setChain(view) {
    const hasStages = view.history.some(item => item.parentId !== null);
    chainFold.disabled = !hasStages;
    $('history').hidden = !chainOpen;
    chainFold.setAttribute('aria-expanded', String(hasStages && chainOpen));
    const selected = view.history.find(item => item.id === view.current?.id);
    const summary = $('chain-current');
    summary.hidden = !hasStages || chainOpen;
    summary.textContent = selected?.number ? stageName(selected) : '';
  }
  chainFold.onclick = () => {
    chainOpen = !chainOpen;
    $('history').hidden = !chainOpen;
    $('chain-current').hidden = chainOpen;
    chainFold.setAttribute('aria-expanded', String(chainOpen));
    layout();
  };

  function toggleInspector(open) {
    inspector.hidden = !open;
    inspectorToggle.setAttribute('aria-expanded', String(open));
    if (!open && inspector.contains(document.activeElement)) inspectorToggle.focus({preventScroll: true});
    layout();
    refresh();
  }
  // Start with the Mac sidebar where there is room. Never override a manual toggle on resize.
  if (matchMedia('(min-width: 1280px) and (min-height: 800px) and (pointer: fine)').matches) {
    inspector.hidden = false;
    inspectorToggle.setAttribute('aria-expanded', 'true');
  }
  inspectorToggle.onclick = () => toggleInspector(inspector.hidden);
  $('inspect-close').onclick = () => toggleInspector(false);
  inspector.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      toggleInspector(false);
    }
  });

  function updateInspector(editor, lab, active) {
    if (inspector.hidden || document.hidden) return;
    const curve = active && editor?.querySelector('canvas[data-active-label]')?.dataset;
    const heading = curve?.activeLabel || lab || 'Inspector';
    const color = curve?.activeColor || '';
    const file = $('input-name').textContent;
    const rows = [];
    if (active && editor) {
      for (const readout of editor.querySelectorAll('.currentValues .readout')) {
        if (readout.hidden || editor.defaultView.getComputedStyle(readout).display === 'none') continue;
        const label = readout.querySelector('span')?.textContent.trim();
        const value = readout.querySelector('strong,output')?.textContent.trim();
        if (label === 'Editing' && value === heading) continue;
        if (label && value) rows.push([label, value]);
      }
      for (const [label, selector] of inspectorDetails[lab] ?? []) {
        const detail = editor.querySelector(selector);
        if (!detail || detail.closest('[hidden]')) continue;
        const value = selector === '#parameterLegend'
          ? Array.from(detail.children, item => item.textContent.trim()).join(' · ')
          : detail.textContent.trim().replace(/^Source window · /i, '');
        if (value) rows.push([label, value]);
      }
    }
    const signature = JSON.stringify([lab, file, heading, color, rows]);
    if (signature === inspectorText) return;
    inspectorText = signature;
    if ($('inspect-lab').textContent !== lab) {
      $('inspect-lab').textContent = lab;
      $('inspector-values').parentElement.scrollTop = 0;
    }
    if ($('inspect-file').title !== file) {
      $('inspect-file').textContent = file;
      $('inspect-file').title = file;
    }
    const title = $('inspector-title');
    title.hidden = heading === lab;
    if (title.textContent !== heading) title.textContent = heading;
    title.style.setProperty('--curve-color', color);
    // During playback only the changing values need to be repainted.
    const values = $('inspector-values');
    if (values.children.length === rows.length &&
        rows.every(([label], i) => values.children[i].firstChild.textContent === label)) {
      rows.forEach(([, value], i) => {
        const row = values.children[i];
        if (row.lastChild.textContent !== value) {
          row.lastChild.textContent = value;
          row.classList.toggle('long-detail', value.length > 17);
        }
      });
      return;
    }
    values.replaceChildren(...rows.map(([label, value]) => {
      const row = document.createElement('div');
      const name = document.createElement('dt');
      const data = document.createElement('dd');
      name.textContent = label;
      data.textContent = value;
      if (value.length > 17) row.className = 'long-detail';
      row.append(name, data);
      return row;
    }));
  }

  function syncTones() {
    if (resultWave.hidden || document.hidden || !result || result !== envelopePacket) {
      cancelTones?.();
      cancelTones = null;
      return;
    }
    if (tones || cancelTones) return;
    const packet = result;
    cancelTones = requestOutputTones(packet, colors => {
      if (packet !== result) return;
      tones = colors;
      cancelTones = null;
      queuePaint();
    });
  }

  function updateResult(next, seconds, gain, {canPrepare, preparing}) {
    const packet = next?.exportPacket || next?.packet;
    if (result !== packet) {
      cancelTones?.();
      tones = cancelTones = null;
      result = packet;
      map = null;
      envelope = envelopePacket = pendingPacket = null;
      context?.clearRect(0, 0, canvas.width, canvas.height);
      if (packet) {
        canvas.style.setProperty('--output-wave-height', Math.max(84, 24 + 16 * packet.channels.length) + 'px');
      }
    }
    const metadata = $('result-meta');
    const duration = packet ? packet.channels[0].length / packet.sampleRate : 0;
    const label = packet
      ? `WAV ${packet.channels.length} ch · ${packet.sampleRate / 1000} kHz · ${duration.toFixed(2)} s${packet.channels.length > 2 ? ' · Stereo preview' : ''}`
      : preparing ? 'Preparing waveform…' : 'No output yet';
    if (metadata.textContent !== label) metadata.textContent = label;
    previewButton.hidden = !!packet || !canPrepare || preparing;
    const wasVisible = !resultWave.hidden;
    resultFold.disabled = !packet;
    resultWave.hidden = !packet || !resultOpen;
    mode.hidden = resultWave.hidden || analysisFailed;
    if (packet) {
      const kind = sonogram ? 'sonogram, strongest channel per band' : 'waveform';
      const description = `${packet.channels.length}-channel output ${kind}`;
      if (canvas.getAttribute('aria-label') !== description) canvas.setAttribute('aria-label',description);
    }
    resultFold.setAttribute('aria-expanded', String(!resultWave.hidden));
    if (wasVisible !== !resultWave.hidden) {
      layout();
      syncTones();
    }
    if (resultWave.hidden || document.hidden) return;
    if (packet !== envelopePacket && packet !== pendingPacket) void summarize(packet);
    if (gain !== visibleGain) queuePaint();
    visibleGain = gain;
    cursorSeconds = seconds;
    updateCursor(duration);
  }
  resultFold.onclick = () => {
    resultOpen = resultWave.hidden;
    refresh();
  };
  previewButton.onclick = async () => {
    resultOpen = true;
    const restoreFocus = document.activeElement === previewButton;
    await prepareResult();
    if (!resultWave.hidden) {
      if (restoreFocus && document.activeElement === document.body) resultFold.focus({preventScroll: true});
      requestAnimationFrame(() => resultWave.scrollIntoView({block: 'nearest'}));
    }
  };

  async function summarize(packet) {
    pendingPacket = packet;
    const count = Math.min(1024, packet.channels[0].length);
    const lanes = packet.channels.map(() => new Float32Array(count * 2));
    for (let i = 0; i < count; i++) {
      for (const [index, lane] of lanes.entries()) {
        const samples = packet.channels[index];
        const start = Math.floor(i * samples.length / count);
        const end = Math.floor((i + 1) * samples.length / count);
        let low = 0, high = 0;
        for (let j = start; j < end; j++) {
          const sample = samples[j];
          if (sample < low) low = sample;
          if (sample > high) high = sample;
        }
        lane[2 * i] = low;
        lane[2 * i + 1] = high;
      }
      if (i % 16 === 15 && packet.channels[0].length * packet.channels.length > 960000) {
        await new Promise(resolve => setTimeout(resolve, 0));
        if (pendingPacket !== packet) return;
        if (resultWave.hidden || document.hidden) {
          pendingPacket = null;
          return;
        }
      }
    }
    if (pendingPacket !== packet) return;
    pendingPacket = null;
    envelopePacket = packet;
    envelope = lanes;
    queuePaint();
    syncTones();
  }

  function updateCursor(duration) {
    const cursor = $('output-cursor');
    cursor.hidden = !envelope;
    if (!envelope) return;
    const progress = Math.max(0, Math.min(1, cursorSeconds / duration || 0));
    cursor.style.setProperty('--output-progress', String(progress));
  }

  function queuePaint() {
    if (!paintFrame && !resultWave.hidden && !document.hidden) paintFrame = requestAnimationFrame(paint);
  }
  function paint() {
    paintFrame = 0;
    if (resultWave.hidden || document.hidden || !context || !result) return;
    const {width, height} = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio || 1, 2);
    const style = getComputedStyle(resultWave);
    const left = parseFloat(style.getPropertyValue('--output-axis-start'));
    const insetEnd = parseFloat(style.getPropertyValue('--output-axis-end'));
    const right = Math.max(left + 1, width - insetEnd), bottom = height - 19;
    const span = right - left;
    const packet = result;
    const duration = packet.channels[0].length / packet.sampleRate;
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    context.scale(scale, scale);
    context.font = '11px system-ui';
    context.strokeStyle = '#96aabb34';
    const ticks = waveformDivisions(span);
    for (let i = 0; i <= ticks; i++) {
      const x = left + span * i / ticks;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, bottom);
      context.stroke();
    }
    paintWaveTimeLabels(context, left, span, bottom + 12.5, ticks, duration);
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    if (sonogram) {
      if (map) context.drawImage(map,left,0,span,bottom);
      context.fillStyle = '#b8c9d8';
      context.fillText('18k',left-15,8);
      context.fillText('35 Hz',left-15,bottom-6);
      if (!map) {
        context.textAlign = 'center';
        context.fillText('Analysing…',left+span/2,bottom/2);
      }
      updateCursor(duration);
      return;
    }
    const laneHeight = bottom / packet.channels.length;
    for (let ch = 0; ch < packet.channels.length; ch++) {
      const middle = laneHeight * (ch + .5);
      const level = laneHeight * .46;
      context.fillStyle = '#c9dae8';
      context.fillText(packet.channels.length === 2 ? 'LR'[ch] : String(ch + 1), left - 15, middle);
      context.fillStyle = '#96aabb32';
      context.fillRect(left, middle, span, 1 / scale);
      const lane = envelope?.[ch];
      if (!lane?.length) continue;
      context.fillStyle = lanePaint(context, tones?.[ch], ch, left, right);
      context.beginPath();
      const count = lane.length / 2;
      const clip = value => Math.max(-1, Math.min(1, value * visibleGain));
      // Each peak stands for an interval. Center it and cover both edges, even for a one-frame file.
      context.moveTo(left, middle - clip(lane[1]) * level);
      for (let i = 0; i < count; i++) context.lineTo(left + span * (i + .5) / count, middle - clip(lane[i * 2 + 1]) * level);
      context.lineTo(right, middle - clip(lane[lane.length - 1]) * level);
      context.lineTo(right, middle - clip(lane[lane.length - 2]) * level);
      for (let i = count - 1; i >= 0; i--) context.lineTo(left + span * (i + .5) / count, middle - clip(lane[i * 2]) * level);
      context.lineTo(left, middle - clip(lane[0]) * level);
      context.closePath();
      context.fill();
    }
    updateCursor(duration);
  }
  new ResizeObserver(queuePaint).observe(canvas);
  document.addEventListener('visibilitychange', () => {
    syncTones();
    if (!document.hidden) {
      refresh();
      queuePaint();
    }
  });
  return {setChain, updateInspector, updateResult, updateAnalysis};
}
