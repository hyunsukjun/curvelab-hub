// Display analysis only. The worker receives small copies, never the audio used by playback or export.
import {FFT} from '../labs/oscillator/src/fft.js';

const size = 4096;
const bins = 192;
const fft = new FFT(size);
const real = new Float64Array(size);
const imag = new Float64Array(size);
const hann = new Float64Array(size);
let windowFrames = 0;
const edges = Int32Array.from({length: bins + 1}, (_, i) =>
  Math.round(35 * (18000 / 35) ** (i / bins) * size / 48000));

edges[bins]++; // Include the 18 kHz bin in the last band.
self.onmessage = ({data: {revision, start, count, channels, samples, frames = size}}) => {
  // A short clip fills its own window before zero-padding, not just the leading slope.
  if (windowFrames !== frames) {
    windowFrames = frames;
    hann.fill(0);
    for (let i = 0; i < frames; i++) hann[i] = frames < 8 ? 1 : .5 - .5 * Math.cos(2 * Math.PI * i / frames);
  }
  const levels = new Float32Array(count * bins);
  for (let t = 0; t < count; t++) {
    // Keep the strongest channel per band. Anti-phase channels must not cancel visually.
    for (let ch = 0; ch < channels; ch++) {
      const offset = (t * channels + ch) * size;
      for (let i = 0; i < size; i++) real[i] = samples[offset + i] * hann[i];
      imag.fill(0);
      fft.transform(real, imag);
      for (let b = 0; b < bins; b++) {
        const index = t * bins + b;
        let power = levels[index];
        const end = Math.max(edges[b] + 1, edges[b + 1]);
        for (let i = edges[b]; i < end; i++) power = Math.max(power, real[i] ** 2 + imag[i] ** 2);
        levels[index] = power;
      }
    }
  }
  // Full-scale, bin-centred sine = 0 dBFS after compensating for the Hann window.
  const correction = ((frames < 8 ? 1 : 4) / frames) ** 2;
  for (let i = 0; i < levels.length; i++) levels[i] = 10 * Math.log10(Math.max(1e-15, levels[i] * correction));
  self.postMessage({revision, start, levels}, [levels.buffer]);
};
