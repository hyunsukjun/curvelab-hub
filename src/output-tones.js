// The output can have eight channels. Share the Input tone palette and analysis
// worker code, but never share its worker instance or transfer any audio buffers.
import {toneColor} from '../labs/audio/src/source-colors.js';

export function requestOutputTones(packet, onReady) {
  let worker;
  const release = () => {
    worker?.terminate();
    worker = null;
  };
  // During a drag, paint the peaks immediately and wait for the latest result.
  const timer = setTimeout(() => {
    try {
      const size = 1024;
      const {channels, sampleRate: rate} = packet;
      const length = channels[0].length;
      // At most 512 windows across all lanes (2 MiB), independent of duration.
      const count = Math.min(Math.ceil(length / size), Math.floor(512 / channels.length));
      const lanes = channels.map(samples => {
        const copy = new Float32Array(count * size);
        for (let i = 0; i < count; ++i) {
          const center = (i + .5) * length / count;
          const start = Math.max(0, Math.min(length - size, Math.round(center - size / 2)));
          copy.set(samples.subarray(start, start + size), i * size);
        }
        return copy;
      });
      worker = new Worker(new URL('../labs/audio/src/source-color-worker.js', import.meta.url), {type:'module'});
      worker.onmessage = ({data}) => {
        if (!worker) return;
        release();
        onReady(data.map(lane => Array.from(lane, toneColor)));
      };
      worker.onerror = worker.onmessageerror = release;
      worker.postMessage({lanes, size, count, rate}, lanes.map(l => l.buffer));
    } catch {
      // Plain channel colours remain usable without module workers.
      release();
    }
  }, 240);
  return () => {
    clearTimeout(timer);
    release();
  };
}

export function lanePaint(context, colors, channel, left, right) {
  if (!colors?.length) return channel % 2 ? '#82b7ec' : '#68d9c6';
  if (colors.length === 1) return colors[0];
  const gradient = context.createLinearGradient(left, 0, right, 0);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}
