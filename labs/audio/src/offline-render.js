import { MAX_OUTPUT_SECONDS } from "./output-policy.js?v=20261007-5min1";
import { exportWav } from "./wav-export.js?v=20261025-fade10";
import { encodeWav } from "./wav-encoder.js?v=20261006-stream-01";
import { prepareWavChannels } from "./wav-output.js?v=20261025-fade10";
import {
  TRANSFORM_CONSTANTS,
  alignedGrainStart,
  centsFromNorm,
  coherentGrainScale,
  createSeededRandom,
  effectiveSpeedAt,
  estimateOutputDuration,
  grainEnvelope,
  grainMixScale,
  grainOverlapCorrection,
  grainStart,
  initialPlaybackDirection,
  panFromNorm,
  readCubic,
  smoothingForBlock,
  speedDirection,
  transformCanUseDirect,
  valueAt
} from "./transform-core.js?v=20261003-01";


// A centered 4 ms window follows the output clock, even when adjacent grains
// read different input times. Smooth the position, never the channel gains.
function movingPan(points, frames, rate) {
  if (!points?.some(p => p.y !== points[0].y)) return null;
  const radius = Math.min(frames - 1, Math.round(rate * 0.002));
  const history = new Float64Array(2 * radius + 1);
  const last = Math.max(1, frames - 1);
  let cursor = 1;
  const segment = [points[0], points[1]];
  const position = frame => {
    const x = frame / last;
    while (cursor + 1 < points.length && x > segment[1].x) {
      segment[0] = segment[1];
      segment[1] = points[++cursor];
    }
    return panFromNorm(valueAt(segment, x));
  };
  let sum = 0;
  for (let i = 0; i < history.length; i++) sum += (history[i] = position(i - radius));
  let slot = 0;
  return frame => {
    const pan = Math.max(-1, Math.min(1, sum / history.length));
    sum -= history[slot];
    history[slot] = position(frame + radius + 1);
    sum += history[slot];
    if (++slot === history.length) slot = 0;
    return (pan + 1) * Math.PI * 0.25;
  };
}

export async function renderOffline({ audioBuffer, curves, settings, signal, onProgress, includePCM = true, pcmOnly = false, cooperative = true }) {
  if (signal?.aborted) throw new DOMException("Render cancelled", "AbortError");
  const sourceRate = audioBuffer.sampleRate;
  const sourceDuration = audioBuffer.duration;
  const globalDirection = settings.globalDirection < 0 ? -1 : 1;
  const requestedDuration = estimateOutputDuration(sourceDuration, curves.stretch);
  const maxDuration = MAX_OUTPUT_SECONDS;
  if (requestedDuration > maxDuration) {
    const error = new RangeError("Estimated output exceeds 5 minutes. Use a shorter source excerpt or increase Speed. No file was saved.");
    error.code = "EXPORT_DURATION_LIMIT";
    throw error;
  }
  const left = audioBuffer.getChannelData(0);
  const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;
  const outputDuration = requestedDuration;
  const outLength = Math.max(1, Math.ceil(outputDuration * sourceRate));
  const outL = new Float32Array(outLength);
  const outR = new Float32Array(outLength);
  const directMode = transformCanUseDirect(curves.stretch, curves.pitch);
  let lastProgress = 0;
  let lastYield = performance.now();

  const yieldToPage = cooperative || !pcmOnly || signal;
  const nextAngle = movingPan(curves.pan, outLength, sourceRate);
  const angle = (panFromNorm(valueAt(curves.pan, 0)) + 1) * Math.PI * 0.25;
  const leftPan = Math.cos(angle) * 1.41421356237;
  const rightPan = Math.sin(angle) * 1.41421356237;

  if (directMode) {
    const initialDirection = initialPlaybackDirection(curves.stretch, globalDirection);
    let sourceFrame = initialDirection < 0 ? left.length - 3 : 0;
    for (let i = 0; i < outLength; i += 1) {
      if (signal?.aborted) throw new DOMException("Render cancelled", "AbortError");
      const norm = outLength > 1 ? Math.min(1, i / (outLength - 1)) : 0;
      const speed = effectiveSpeedAt(curves.stretch, norm, globalDirection);
      const current = nextAngle ? nextAngle(i) : angle;
      const l = nextAngle ? Math.cos(current) * 1.41421356237 : leftPan;
      const r = nextAngle ? Math.sin(current) * 1.41421356237 : rightPan;
      outL[i] = Math.tanh(readCubic(left, sourceFrame) * settings.outputGain * l);
      outR[i] = Math.tanh(readCubic(right, sourceFrame) * settings.outputGain * r);
      sourceFrame = Math.max(0, Math.min(left.length - 3, sourceFrame + speed));

      if ((i & 1023) !== 0) continue;
      const progress = i / outLength;
      const now = performance.now();
      if (progress - lastProgress > 0.01 || now - lastYield > 60) {
        lastProgress = progress;
        onProgress?.(progress);
        lastYield = now;
        if (yieldToPage) await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    return finishWav(outL, outR, sourceRate, requestedDuration > maxDuration, signal, onProgress, includePCM, pcmOnly);
  }

  const grainSamples = Math.max(TRANSFORM_CONSTANTS.minGrainSamples, Math.round((settings.grainSizeMs / 1000) * sourceRate));
  const density = Math.max(2, settings.density);
  const hop = Math.max(TRANSFORM_CONSTANTS.minHopSamples, Math.round(grainSamples / density));
  // The full overlap repeats each hop. Keep only the first grain of weights
  // and a sliding grain of freeze contributions instead of two full tracks.
  const count = Math.min(grainSamples, outLength);
  const weights = Float64Array.from({ length: count }, (_, i) => grainEnvelope(i / (grainSamples - 1)));
  const overlap = new Float32Array(count);
  for (let start = 0; start < count; start += hop) {
    for (let i = start; i < count; i++) overlap[i] += weights[i - start];
  }
  const frozen = new Float32Array(count);
  let freezeEnd = 0;
  let peak = 0;
  const randomSamples = settings.randomness * grainSamples * TRANSFORM_CONSTANTS.jitterFactor;
  const speedSmoothing = smoothingForBlock(TRANSFORM_CONSTANTS.speedSmoothing, hop);
  const rateSmoothing = smoothingForBlock(TRANSFORM_CONSTANTS.rateSmoothing, hop);
  const nextRandom = createSeededRandom();
  const initialDirection = initialPlaybackDirection(curves.stretch, globalDirection);
  let lastReadDirection = initialDirection;
  let sourceFrame = initialDirection < 0 ? left.length - 3 : 0;
  let smoothSpeed = effectiveSpeedAt(curves.stretch, 0, globalDirection);
  let smoothRate = Math.pow(2, centsFromNorm(valueAt(curves.pitch, 0)) / 1200);
  let previousGrain = null;

  for (let outPos = 0; outPos < outLength; outPos += hop) {
    if (signal?.aborted) {
      throw new DOMException("Render cancelled", "AbortError");
    }

    const norm = Math.min(1, outPos / Math.max(1, outLength - 1));
    const speed = effectiveSpeedAt(curves.stretch, norm, globalDirection);
    const cents = centsFromNorm(valueAt(curves.pitch, norm));
    const rate = Math.pow(2, cents / 1200);
    smoothSpeed += (speed - smoothSpeed) * speedSmoothing;
    smoothRate += (rate - smoothRate) * rateSmoothing;
    const center = sourceFrame;
    lastReadDirection = speedDirection(smoothSpeed, lastReadDirection);
    const grainRate = smoothRate * lastReadDirection;
    const freeze = Math.abs(smoothSpeed) <= TRANSFORM_CONSTANTS.freezeThreshold;
    const jitter = freeze ? (nextRandom() - 0.5) * randomSamples : 0;
    const nominal = grainStart(center, grainSamples, grainRate, left.length, jitter);
    const startSource = !freeze && previousGrain
      ? alignedGrainStart(left, right, nominal, grainRate, grainSamples, previousGrain.start + (hop * previousGrain.rate), previousGrain.rate, Math.round(sourceRate * 0.01))
      : nominal;
    const grainScale = freeze ? grainMixScale(settings.outputGain, density) : 1;
    // Constant Pan retains the previous multiplication and rounding order.
    const l = nextAngle ? 1 : leftPan;
    const r = nextAngle ? 1 : rightPan;
    if (freeze) freezeEnd = outPos + count;
    for (let i = 0; i < count && outPos + i < outLength; i++) {
      const write = outPos + i;
      const env = weights[i];
      const read = startSource + (i * grainRate);
      outL[write] += readCubic(left, read) * env * l * grainScale;
      outR[write] += readCubic(right, read) * env * r * grainScale;
      if (freeze) frozen[i] += env;
    }

    // No later grain touches this hop. Apply moving Pan once to its final mix.
    const end = Math.min(outLength, outPos + hop);
    for (let i = outPos; i < end; i++) {
      const env = overlap[i < count ? i : count - hop + (i - count) % hop];
      const part = env > 1e-6 ? frozen[i - outPos] / env : 0;
      const scale = (1 - part) * coherentGrainScale(settings.outputGain, env)
        + part * grainOverlapCorrection(env, density);
      if (nextAngle) {
        const panAngle = nextAngle(i);
        outL[i] *= scale * Math.cos(panAngle) * 1.41421356237;
        outR[i] *= scale * Math.sin(panAngle) * 1.41421356237;
      } else {
        outL[i] *= scale;
        outR[i] *= scale;
      }
      peak = Math.max(peak, Math.abs(outL[i]), Math.abs(outR[i]));
    }
    if (outPos < freezeEnd) {
      frozen.copyWithin(0, hop);
      frozen.fill(0, Math.max(0, count - hop));
    }

    sourceFrame = Math.max(0, Math.min(left.length - 3, sourceFrame + (hop * smoothSpeed)));
    previousGrain = freeze ? null : { start: startSource, rate: grainRate };
    const progress = outPos / outLength;
    const now = performance.now();
    if (progress - lastProgress > 0.01 || now - lastYield > 60) {
      lastProgress = progress;
      onProgress?.(progress);
      lastYield = now;
      if (yieldToPage) await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  const normalise = peak > 0 ? Math.min(1.0, 0.92 / peak) : 1;
  for (let i = 0; i < outLength; i += 1) {
    outL[i] = Math.tanh(outL[i] * normalise);
    outR[i] = Math.tanh(outR[i] * normalise);
  }

  return finishWav(outL, outR, sourceRate, requestedDuration > maxDuration, signal, onProgress, includePCM, pcmOnly);
}

async function finishWav(left, right, sourceRate, truncated, signal, onProgress, includePCM, pcmOnly) {
  if (pcmOnly) return prepareWavChannels(left, right, sourceRate, signal, undefined, true);
  if (!includePCM) {
    const result = await exportWav(left, right, sourceRate, signal, true);
    onProgress?.(1);
    return { ...result, truncated };
  }
  const output = await prepareWavChannels(left, right, sourceRate, signal, undefined, true);
  const blob = await encodeWav(output.left, output.right, output.sampleRate, signal);
  onProgress?.(1);
  return { ...output, duration: output.left.length / output.sampleRate, blob, truncated };
}
