import {protectWavPeak} from './output-peak-guard.js';
import {fadeOutput} from './playback-boundary.js';
import {SpectralEngine} from './spectral-engine.js?v=hub-dsp92a';

// Inside the Hub render worker, samples already belong to this job at 48 kHz.
// Reuse them directly and leave encoding to the selected Sound Chain stage.
export function renderSpectralPCM(channels, {curves = {}, order}, onProgress) {
  const engine = new SpectralEngine(channels, 4096, 48000, curves.shift, curves.stretch,
    0, curves.blur, curves.harmonicity, curves.freeze, order);
  if (channels.length === 2 && order?.[0] === 'freeze') {
    engine.freezeProcessor.input = {channels, window: engine.window};
  }
  const output = channels.map(c => new Float32Array(c.length));
  let last = 0;
  for (let p = 0; p < engine.length; p += engine.hop) {
    const block = engine.nextHop(), count = Math.min(engine.hop, engine.length - p);
    output.forEach((c, i) => c.set(block[i].subarray(0, count), p));
    if (p / engine.length - last > .02) {
      last = p / engine.length;
      onProgress?.(last);
    }
  }
  fadeOutput(output, 48000);
  const metrics = protectWavPeak(output);
  onProgress?.(1);
  return {metrics, hubSamples: output, duration: engine.length / 48000, truncated: false};
}
