import {renderSpectralPCM} from './render-pcm.js?v=hub-dsp92a';
import {encodeWav} from './wav.js?v=20261007-clip-report1';

self.onmessage = ({data}) => {
  try {
    const curves = {
      shift: data.curve, stretch: data.stretchCurve, blur: data.blurCurve,
      harmonicity: data.harmonicityCurve, freeze: data.freezeCurve
    };
    const result = renderSpectralPCM(data.channels, {curves, order: data.order},
      progress => self.postMessage({progress}));
    const blob = encodeWav(result.hubSamples, 48000, result.metrics);
    self.postMessage({...result, blob}, result.hubSamples.map(c => c.buffer));
  } catch (error) { self.postMessage({error: error.message}); }
};
