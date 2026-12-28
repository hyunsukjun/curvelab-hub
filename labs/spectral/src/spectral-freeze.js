import {valueAt} from './curve-editor.js?v=20260929-transport1';

export const neutralFreezeCurve = () => [{x:0,y:0},{x:1,y:0}];
const TAU=2*Math.PI;
const wrap=phase=>phase-TAU*Math.round(phase/TAU);

// Capture a complex spectral state once per hold gesture, then advance phase
// continuously while its magnitude stays fixed. The curve is a wet mix.
export class SpectralFreeze {
  constructor(channels,size,rate,length,curve=neutralFreezeCurve()){
    this.size=size;this.half=size/2;this.hop=size/4;this.rate=rate;this.length=length;
    this.smoothing=1-Math.exp(-this.hop/(rate*.02));
    this.states=Array.from({length:channels},()=>({
      magnitude:new Float64Array(this.half+1),phase:new Float64Array(this.half+1),step:new Float64Array(this.half+1),previous:new Float64Array(this.half+1),
      previousValid:false,captured:false,amount:0
    }));
    this.setCurve(curve);this.reset(0);
  }
  setCurve(curve){
    if(!Array.isArray(curve)||curve.length<2||curve.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))throw new Error('Invalid freeze curve');
    this.curve=curve.map(p=>({x:Math.max(0,Math.min(1,p.x)),y:Math.max(0,Math.min(1,p.y))})).sort((a,b)=>a.x-b.x);
  }
  amountAt(sample){return valueAt(this.curve,Math.max(0,Math.min(1,sample/Math.max(1,this.length-1))));}
  reset(position){this.captureAfter=null;for(const s of this.states){s.magnitude.fill(0);s.phase.fill(0);s.step.fill(0);s.previous.fill(0);s.previousValid=false;s.captured=false;s.amount=this.amountAt(position);}}
  // Offline, only when Freeze receives the original stereo pair. At a
  // quiet onset the tapered frame can catch a few samples of only one side.
  // Pick a shared energy crest, without summing the two audio channels.
  planCapture(start) {
    const {channels:[left,right],window}=this.input;
    const energy = at => {
      let l=0,r=0;
      for(let i=Math.max(0,-at),end=Math.min(this.size,this.length-at);i<end;i++){
        const a=left[at+i]*window[i], b=right[at+i]*window[i];
        l+=a*a; r+=b*b;
      }
      return [l,r];
    };
    const [l,r]=energy(start);
    if(l+r<=1e-22)return null;
    if(start+this.half>0){
      const [a,b]=energy(start-this.hop);
      if(a+b>(l+r)*1e-4)return start; // A manual hold on an existing sound.
    }
    const levels=[[l,r]];
    let peakL=l,peakR=r;
    for(let step=1;step<=5;step++){
      const at=start+step*this.hop;
      if(at>=this.length || this.amountAt(at+this.half)<=.02)break;
      const [a,b]=energy(at);
      if(step===1 && (Math.max(l,a)<=1e-22 || Math.max(r,b)<=1e-22))return start;
      const [prevL,prevR]=levels[step-1];
      levels.push([a,b]);
      peakL=Math.max(peakL,a);
      peakR=Math.max(peakR,b);
      if(a+b<(prevL+prevR)*.98)break;
    }
    if(peakL<=1e-22 || peakR<=1e-22)return start;
    // A strong sustained lane must not move the capture beyond a short
    // transient on the other side. Score both relative to their own peaks.
    const shared=levels.map(([a,b])=>Math.min(a/peakL,b/peakR));
    const peak=Math.max(...shared);
    if(peak===0)return start;
    let pick=shared.findIndex(v=>v>=peak*.985);
    while(pick+1<shared.length && shared[pick+1]>=peak*.985)pick++;
    return start+pick*this.hop;
  }
  process(re,im,frameStart,channel){
    const s=this.states[channel],half=this.half,n=this.size;
    const target=this.amountAt(frameStart+half);
    if(target<=.02)this.captureAfter=null;
    s.amount+=(target-s.amount)*this.smoothing;
    if(target<=.02&&s.amount<1e-5){s.captured=false;}
    if(target<=.02&&!s.captured&&s.amount<1e-5){
      for(let k=0;k<=half;k++)s.previous[k]=Math.atan2(im[k],re[k]);
      s.previousValid=true;return;
    }
    let maximum=0;
    for(let k=0;k<=half;k++)maximum=Math.max(maximum,Math.hypot(re[k],im[k]));
    if(this.input && channel===0 && target>.02 && this.captureAfter===null &&
       !this.states[0].captured && !this.states[1].captured){
      this.captureAfter=this.planCapture(frameStart);
    }
    const capture=target>.02&&!s.captured&&maximum>1e-8 &&
      (this.captureAfter===null || frameStart>=this.captureAfter);
    for(let k=0;k<=half;k++){
      const inputPhase=Math.atan2(im[k],re[k]);
      if(capture){
        s.magnitude[k]=Math.hypot(re[k],im[k]);s.phase[k]=inputPhase;
        const expected=TAU*k*this.hop/n;
        s.step[k]=s.previousValid?expected+wrap(inputPhase-s.previous[k]-expected):expected;
      }else if(s.captured){s.phase[k]=wrap(s.phase[k]+s.step[k]);}
      s.previous[k]=inputPhase;
      if(s.captured||capture){
        const mix=s.amount,heldR=s.magnitude[k]*Math.cos(s.phase[k]),heldI=s.magnitude[k]*Math.sin(s.phase[k]);
        re[k]+=(heldR-re[k])*mix;im[k]+=(heldI-im[k])*mix;
      }
    }
    s.previousValid=true;if(capture)s.captured=true;
    if(!s.captured)return;
    im[0]=0;im[half]=0;
    for(let k=1;k<half;k++){re[n-k]=re[k];im[n-k]=-im[k];}
  }
}
