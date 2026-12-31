import {waveformDivisions} from './curve-stroke.js?v=hub-appearance1';
import {editorWarnings, watchEditorWarnings, showWarnings} from './hub-warnings.js';
import {connectHubHelp} from './help-ui.js?v=web-mac138';
import {createControlHelp} from './control-help.js?v=web-mac138';
import {tooltipLanguage} from './tooltip-language.js?v=web-mac138';
import {labTooltipCopy} from './lab-tooltip-copy.js?v=hub-bank-first-point1';
import {renderSavedHistory, refreshSavedHistoryTitles} from './history-ui.js?v=web-mac138';
import {connectWorkspacePanels} from './workspace-panels.js?v=web-wave138';
import {connectOutputMeter} from './output-meter-ui.js?v=mac-shell1';
import {granularSourceMode} from './granular-source.js';
import {NativeTransport} from './native-transport.js';
import {PCMPlayer} from './player.js?v=hub-loop138';
import {findSourceSeek} from '../labs/audio/src/source-seek.js';
import {HubSession} from './session.js?v=workspace-qa1';
import {configuredOutputChannels} from './channel-output.js?v=hub-channel-output1';
import {OUTPUT_GAIN_MIN_DB,OUTPUT_GAIN_MAX_DB,outputGainForPeak,outputGainLinear} from './output-gain.js?v=hub-live-edits1';
import {renderJob} from './renderer.js?v=hub-dsp92a';
import {connectSourceEditor} from './source-ui.js?v=web-wave138';
import {readAudioFile,validateAudioBuffer} from '../labs/audio/src/audio-import.js';
import {summarizeChannels,peakOf,paintWaveform} from '../labs/audio/src/waveform-view.js?v=web-wave138';
import {analyzeSourceColors} from '../labs/audio/src/source-colors.js';
import {createSourceOverview} from '../labs/audio/src/source-overview.js';
import {encodeWav} from '../labs/granular/src/granular-core.js';
const $=id=>document.getElementById(id),names=['audio','timbre','space','granular','spectral','oscillator'],colors=['#91bde9','#e2cd83','#b99be9','#da9dbf','#ff7047','#28cdb0'];
const controlHelp=createControlHelp();
const outputGain=$('output-gain');
outputGain.min=String(OUTPUT_GAIN_MIN_DB);
outputGain.max=String(OUTPUT_GAIN_MAX_DB);
let outputGainStage=null,selectedWavChannels=2;
function updateOutputGain(){
 const db=outputGain.valueAsNumber;
 const value=db===0?'0 dB':`${db>0?'+':'−'}${Math.abs(db).toFixed(1)} dB`;
 const position=(db-OUTPUT_GAIN_MIN_DB)/(OUTPUT_GAIN_MAX_DB-OUTPUT_GAIN_MIN_DB)*100;
 $('output-gain-value').value=value;
 outputGain.setAttribute('aria-valuetext',db===0?'0 dB, no adjustment':value);
 outputGain.style.setProperty('--gain-start',`${Math.min(50,position)}%`);
 outputGain.style.setProperty('--gain-end',`${Math.max(50,position)}%`);
}
function applyOutputGainControl(){
 updateOutputGain();
 updatePlayingGain();
 refreshDraft();
 queueLiveOutput();
 renderControls();
}
outputGain.addEventListener('input',applyOutputGainControl);
function resetOutputGain(){
 if(outputGain.disabled||outputGain.valueAsNumber===0)return;
 outputGain.value='0';
 applyOutputGainControl();
}
outputGain.addEventListener('keydown',event=>{
 if(event.key!=='0'||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
 event.preventDefault();
 if(!event.repeat)resetOutputGain();
});
$('output-gain-value').addEventListener('dblclick',resetOutputGain);
let active='audio',lastId=null,packet=null,peaks=[],colorsData=null,zoom=1,viewStart=0,waveHeight=180,frameHeight=430,ready=false,syncSerial=0,workspace={byLab:{},active:'audio',grainChannel:'mix'},dirty=false,assetLoading=false,editorFailure=null,sourceCursor=0,lastBusy=false,controlBlocked=true;
let editorLoadController=null,entrySignature=null,entryStageId=null,lastRestoreCount=0,switching=false,irAssetSerial=0,exporting=false;
let irFailure=null;
const records=new Map();const session=new HubSession(renderJob,render);
const currentBridge=()=>ready?records.get(active)?.frame.contentWindow.hubBridge:null;
const transport=new NativeTransport({bridge:()=>auditionBridge,blocked:()=>session.job?'Processing…':eligibility(),changed:()=>{renderControls();updateTransport();},error:error=>{if(error.name!=='AbortError')showError(error);}});
const player=new PCMPlayer(updateTransport);
$('monitor-loop').onclick=()=>player.setLoop(!player.loop);
function inspectorShortcut(event){
 if(event.defaultPrevented||event.isComposing||event.ctrlKey||event.altKey||event.shiftKey||event.metaKey||
    event.key?.toLowerCase()!=='i'||event.target.closest?.('input,select,textarea,[contenteditable],dialog'))return;
 // A width change during a gesture would move the release coordinate.
 if(navigating||resizeDrag||sourceUI.dragging||currentBridge()?.holdingCurveLayout||
    document.querySelector('dialog[open]')||event.target.ownerDocument?.querySelector('dialog[open],canvas:active'))return;
 event.preventDefault();
 if(!event.repeat)$('inspect-toggle').click();
}
document.addEventListener('keydown',inspectorShortcut);
const panels=connectWorkspacePanels({layout:fitEditor,refresh:updateTransport,prepareResult:previewOutput});
let auditionRequest=null,auditionCache=null,outputPosition=0,lastClock=null,transportSerial=0,transportStop=Promise.resolve();
let liveTimer=0,liveUpdating=false,liveDirty=false;
const auditionBridge={
 meter:player.meter,
 stop:async()=>{
  transportSerial++;
  clearLiveOutput();
  const pending=auditionRequest;
  pending?.controller.abort();
  if(pending?.lab==='oscillator')void currentBridge()?.stop();
  auditionRequest=null;
  transportStop=player.stop();
  await transportStop;
  updateTransport();
 },
 transport:{
  pauseCompletes:true,
  state:()=>{
   const packet=player.playing?player.packet:currentPreview()?.packet;
   const duration=packet?.channels[0].length/48000
    || (usesSavedOutput()?session.current.packet.channels[0].length/48000:currentBridge()?.transport.state().duration)
    || session.working?.packet.channels[0].length/48000 || 0;
   const seconds=player.packet?player.frame/48000:outputPosition;
   return {playing:player.playing,seconds:Math.min(duration,seconds),duration};
  },
  async play(){
   const token=++transportSerial;
   // Capture the current settings while the audio device starts.
   const [,output]=await Promise.all([player.unlock(),prepareAudition()]);
   await transportStop;
   if(token!==transportSerial)return;
   const {packet}=output;
   const frame=player.packet===packet?player.frame:Math.min(packet.channels[0].length,Math.round(outputPosition*48000));
   player.set(packet,frame,playbackGain(output),output);
   player.play();
   queueLiveOutput();
  },
  pause:async()=>{
   const token=++transportSerial;
   clearLiveOutput();
   if(auditionRequest?.live)auditionRequest.controller.abort();
   await player.pause();
   // A newer Stop or stage change owns the clock once the fade finishes.
   if(token===transportSerial)outputPosition=player.frame/48000;
  },
  seek:progress=>seekAudition(progress*auditionBridge.transport.state().duration)
 },
 seekSource:seconds=>{
  // The source waveform stays on input time even when the saved output is longer.
  if(active==='granular'||active==='oscillator')return false;
  if(active==='audio'&&!usesWorkingAudio()){
   const duration=auditionBridge.transport.state().duration,sourceDuration=session.working.packet.channels[0].length/48000;
   const {curves,settings}=currentSpec();
   const progress=findSourceSeek({sourceDuration,curve:curves.stretch,direction:settings.globalDirection,
    outputDuration:duration,target:seconds,current:duration?auditionBridge.transport.state().seconds/duration:0});
   if(progress===null)return false;
   return seekAudition(progress*duration);
  }
  return seekAudition(seconds);
 }
};
async function seekAudition(seconds){
 const token=++transportSerial,wasPlaying=player.playing;
 clearLiveOutput();
 outputPosition=seconds;
 if(player.packet){
  await player.pause();
  if(token!==transportSerial||!player.packet)return false;
  const {packet,output}=player;
  player.set(packet,Math.min(packet.channels[0].length,Math.round(seconds*48000)),playbackGain(output),output);
  if(wasPlaying){player.play();queueLiveOutput();}
 }
 return true;
}
async function invalidateAudition(){
 auditionCache=null;
 outputPosition=auditionBridge.transport.state().seconds;
 await stopPlayback();
}
function playbackGain(output){
 const db=outputGain.valueAsNumber;
 if(!output)return 1;
 if(output.bypass&&db===output.gainDb)return 1;
 if(output.gainReference){
  const {inputPeakDb,gainDb}=output.gainReference;
  const peak=inputPeakDb===null?0:outputGainLinear(inputPeakDb);
  return outputGainForPeak(peak,db).gain/outputGainLinear(gainDb);
 }
 return outputGainForPeak(output.peak,db).gain;
}
function updatePlayingGain(){
 const gain=playbackGain(player.output);
 player.setGain(gain,player.replacement?playbackGain(player.replacement.output):gain);
}
function clearLiveOutput(){
 clearTimeout(liveTimer);
 liveTimer=0;
 liveDirty=false;
}
function queueLiveOutput(){
 if(!player.playing||player.release||switching)return;
 liveDirty=true;
 if(!liveTimer&&!liveUpdating)liveTimer=setTimeout(refreshLiveOutput,50);
}
async function refreshLiveOutput(){
 liveTimer=0;
 if(!liveDirty||!player.playing||player.release||switching||session.job||eligibility())return;
 if(player.replacement){queueLiveOutput();return;}
 liveDirty=false;
 const token=transportSerial;
 const current=()=>token===transportSerial&&player.playing&&!player.release&&!switching;
 liveUpdating=true;
 try{
  if(auditionPlan().key===player.output?.key)return;
  const output=await prepareAudition({live:true});
  if(!current()||output.key===player.output?.key)return;
  const plan=auditionPlan();
  // An older Timbre render must not replace playback across a bank gain change.
  if(active==='timbre' && output.key!==plan.key && output.bankLevelMatching!==plan.bankLevelMatching)return;
  const latest=plan.key;
  if(latest!==player.output?.key&&(output.key===latest||output.packet.channels[0].length>player.frame)){
   player.replace(output,playbackGain(output),output.key===latest);
  }
 }catch(error){
  if(current()&&error.name!=='AbortError')showError(error);
 }finally{
  liveUpdating=false;
  if(liveDirty)queueLiveOutput();
 }
}
const sourceUI=connectSourceEditor(session,draw,viewRange,frame=>{sourceCursor=frame;if(!session.job)void transport.seekSource(frame/48000);draw();},async()=>{saveWorkspace();await stopPlayback();},()=>renderControls(),()=>sourceCursor,tool=>applySharedTool(tool));
const overviewPaint=createSourceOverview($('overview-canvas'));

const signature=s=>JSON.stringify(s,(key,value)=>ArrayBuffer.isView(value)?{type:value.constructor.name,length:value.length}:value instanceof ArrayBuffer?{bytes:value.byteLength}:value);
const title=s=>s[0].toUpperCase()+s.slice(1),fmt=n=>{const min=Math.floor(n/60),sec=(n%60).toFixed(2).padStart(5,'0');return String(min).padStart(2,'0')+':'+sec};
function showError(e){irFailure=null;session.status=e.message||String(e);session.error=session.status;session.noteOutputLimitError(e);session.emit();}
function saveWorkspace(){if(ready&&records.get(active)?.frame.contentWindow.hubBridge){workspace.byLab[active]=records.get(active).frame.contentWindow.hubBridge.snapshot();workspace.active=active;workspace.grainChannel=$('grain-channel').value;}session.rememberWorkspace(workspace);}
function processingSignature(lab,spec,snapshot){
 if(lab==='timbre'){
  const {settings,curves}=spec;
  const activeCurves=Object.entries(curves).filter(([name])=>settings.chainOrder.some(effect=>name.startsWith(effect)));
  // An inactive layout is editor state, not a change to the sound.
  const {resonatorPreset,resonatorCount,resonatorModel,bankLowHarmonics,bankProfile,bankFrequencyMinHz,bankLevelMatching,...processingSettings}=settings;
  return signature({settings:settings.resonatorEnabled?settings:{...processingSettings,resonatorPreset:null},curves:activeCurves});
 }
 if(lab==='space'){
  const {direction,distance,format,bypassed,roomSettings}=spec;
  return signature({direction,directionEnabled:snapshot.extra.effectEnabled.direction,
   distance:bypassed?null:distance,format,room:roomSettings.enabled?roomSettings:null});
 }
 if(lab!=='oscillator')return signature(spec);
 // Analysis, level matching and the derived IR length are engine state.
 const {analysisResult,impulseRevision,tailSeconds,curves,convolutionEnabled,convolutionWet,...settings}=spec.settings;
 if(settings.soundMode==='resynthesis'){
  const {basePitch,...otherCurves}=curves;
  return signature({mode:settings.soundMode,duration:settings.durationSeconds,
   waveform:settings.waveform,layout:settings.sourceLayout,modulation:settings.modulationMode,
   ratios:settings.sourceLayout==='multiplier'?settings.multiplierText:null,
   modRatio:settings.modulationMode==='off'?null:settings.modulationRatio,
   partials:snapshot.dom.partialCountSelect.value,curves:otherCurves,
   basePitch:snapshot.extra.editedCurves.basePitch?basePitch:null});
 }
 return signature({settings,curves,ir:convolutionEnabled&&convolutionWet>0
  ? [workspace.irAssetId,snapshot.extra.appliedImpulsePercent,convolutionWet] : null});
}
function controlledDuration(lab,spec){
 return lab==='granular'||lab==='oscillator'?spec.settings.durationSeconds:null;
}
function reopenedInputChanged(){
 return Boolean(session.reopened&&sourceInputChanged());
}
function sourceInputChanged(){
 return Boolean(session.working&&session.working.editState!==session.editBase.editState);
}
function entryOutputGain(){
 return session.reopened?.recipe.outputGainDb??0;
}
function refreshDraft(){
 dirty=records.get(active)?.processingSignature!==entrySignature||
  outputGain.valueAsNumber!==entryOutputGain()||reopenedInputChanged();
}
function syncRangeFill(slider){
 if(!slider)return;
 const progress=100*(slider.valueAsNumber-Number(slider.min))/(Number(slider.max)-Number(slider.min));
 const value=progress+'%';
 if(slider.style.getPropertyValue('--hub-range-progress')!==value)
  slider.style.setProperty('--hub-range-progress',value);
}
function styleLabWorkspace(frame){
 const slider=frame.contentDocument.querySelector('#durationInput,#reverbDecay');
 if(slider){
  syncRangeFill(slider);
  slider.addEventListener('input',()=>syncRangeFill(slider));
 }
 const stylesheet=frame.contentDocument.createElement('link');
 stylesheet.rel='stylesheet';
 stylesheet.href=new URL('./workspace-lab.css?v=web-mac138',import.meta.url).href;
 stylesheet.onload=()=>{if(!frame.hidden)fitEditor();};
 frame.contentDocument.head.append(stylesheet);
}
async function getFrame(lab){
 if(records.has(lab))return records.get(lab).promise;
 const frame=document.createElement('iframe');frame.title=title(lab)+' curve editor';frame.hidden=lab!==active;
 for(const [key,r]of records)r.frame.hidden=key!==active;
 const rec={frame,task:Promise.resolve(),loadedId:null};
 rec.promise=new Promise((resolve,reject)=>{
  let settled=false;
  const fail=error=>{if(settled)return;settled=true;clearInterval(timer);clearTimeout(timeout);if(records.get(lab)===rec)records.delete(lab);frame.remove();reject(error);};
  const finish=()=>{if(settled)return;try{const bridge=frame.contentWindow?.hubBridge;if(!bridge)return;const defaults=bridge.defaults();if(lab==='audio')rec.neutralSignature=signature({curves:defaults.curves,settings:defaults.extra.settings});frame.contentDocument.body.dataset.hubLab=lab;styleLabWorkspace(frame);frame.contentDocument.addEventListener('keydown',inspectorShortcut);controlHelp.connectLab(frame,lab,labTooltipCopy[lab]);watchLabEdits(lab,rec);watchEditorWarnings(frame.contentDocument,()=>{if(lab===active)refreshWarnings();});rec.defaults=defaults;settled=true;clearInterval(timer);clearTimeout(timeout);resolve(rec);}catch(error){fail(new Error(title(lab)+' editor could not initialize: '+(error.message||String(error))));}};
  const timer=setInterval(finish,80),timeout=setTimeout(()=>fail(new Error(title(lab)+' editor did not load. Retry or select another Lab.')),45000);frame.onload=finish;
 });records.set(lab,rec);$('frames').append(frame);
 frame.src=`labs/${lab}/index.html?hub=1&shell=hub-reverb1`;return rec.promise;
}
async function syncEditor(){
 editorLoadController?.abort();
 const controller=new AbortController();editorLoadController=controller;
 const token=++syncSerial,previousFailure=editorFailure;
 ready=false;editorFailure=null;renderControls();
 try{
  const lab=active,rec=await getFrame(lab);if(token!==syncSerial)return;
  for(const [key,r]of records)r.frame.hidden=key!==lab;
  const p=session.packet(),id=session.view().current?.inputId,saved=structuredClone(workspace.byLab[lab]||null);
  rec.task=rec.task.catch(()=>{}).then(async()=>{
   if(token!==syncSerial)return;
   const bridge=rec.frame.contentWindow.hubBridge;
   const reload=rec.loadedId!==id;
   // Oscillator analyzes the new input with the saved partial count and IR.
   const restoreBeforeLoad=reload&&lab==='oscillator'&&saved&&p?.channels[0].length;
   if(reload){
    bridge.restore(restoreBeforeLoad?saved:rec.defaults);
    if(p?.channels[0].length)await bridge.load(p,{signal:controller.signal});
    rec.loadedId=id;
   }
   if(token!==syncSerial)return;
   if(saved&&!restoreBeforeLoad)bridge.restore(saved);
   // Original can reuse the same input buffer while discarding its previous controls.
   if(!saved&&!reload)bridge.restore(rec.defaults);
   bridge.setEditingTool(sourceUI.tool||'pen');
   if(lab==='granular')await bridge.routeSource(granularSourceMode(workspace.grainChannel));
   if(token!==syncSerial)return;
   bridge.meter?.setGainDb(outputGain.valueAsNumber);
   bridge.resize();
  });
  await rec.task;if(token!==syncSerial)return;
  rec.frame.contentDocument.body.dataset.hubLab=lab;
  const bridge=rec.frame.contentWindow.hubBridge,snap=bridge.snapshot();
  workspace.byLab[lab]=snap;rec.signature=signature(snap);
  ready=true;
  const spec=currentSpec();
  rec.processingSignature=processingSignature(lab,spec,snap);
  rec.outputDuration=controlledDuration(lab,spec);
  rec.range=rec.frame.contentDocument.querySelector('#durationInput,#reverbDecay');
  syncRangeFill(rec.range);
  entrySignature??=rec.processingSignature;
  refreshDraft();
  if(previousFailure&&session.error===previousFailure.message){session.error="";session.status="Editor ready · Current input retained";session.emit();}
  fitEditor();renderControls();
 }catch(e){if(token!==syncSerial)return;ready=false;editorFailure=e;showError(e);}
}
let editorRatio=0,editorBudget=610,layoutFrame=0,layoutRunning=false;
function fitEditor(){
 if(layoutFrame)return;
 layoutFrame=requestAnimationFrame(()=>{layoutFrame=0;layoutEditors();});
}
function alignLabParameters(lab, doc){
 const controls=lab==='timbre'?doc.getElementById('parameterBar'):doc.querySelector('.roomControls');
 if(!controls||controls.hidden)return;
 const parent=lab==='timbre'?doc.querySelector('.effectChain > .effectModule.active:not([hidden])'):doc.getElementById('reverbMode');
 if(!parent)return;
 const {left,right}=controls.parentElement.getBoundingClientRect();
 const start=parent.getBoundingClientRect().left;
 // Keep Timbre's entire parameter group on one line whenever the frame allows.
 // Its intrinsic width is independent of the previous effect's indentation.
 const indent=lab==='timbre'
  ?Math.max(0,Math.min(start-left,right-left-controls.getBoundingClientRect().width))
  :right-start>=180?Math.max(0,start-left):0;
 const offset=indent+'px';
 if(controls.style.getPropertyValue('--hub-parameter-indent')!==offset)controls.style.setProperty('--hub-parameter-indent',offset);
}
// Move existing controls only when the row changes, keeping Tab order and focus.
function moveControl(control,parent,before=null){
 if(control.parentElement===parent)return;
 if(parent.moveBefore){parent.moveBefore(control,before);return;}
 const focused=control.ownerDocument.activeElement;
 parent.insertBefore(control,before);
 if(control.contains(focused))focused.focus({preventScroll:true});
}
function placeLabControls(lab,doc){
 const editor=doc.querySelector('.editor');
 const inline=doc.defaultView.getComputedStyle(editor).getPropertyValue('--hub-inline-controls').trim()==='1';
 if(lab==='granular'){
  // Reserve 300px for Input and Original, 170px for Grain source and 50px for gaps.
  const tools=$('input-actions'),bar=tools.parentElement;
  const fits=bar.clientWidth-tools.offsetWidth>=520&&matchMedia('(pointer: fine)').matches;
  const anchor=fits?tools:$('open-ir');
  moveControl($('granular-route'),anchor.parentElement,anchor);
  moveControl(editor.querySelector('.curveActions'),inline?editor:editor.querySelector('.legend'),
   inline?doc.getElementById('durationPanel').nextElementSibling:null);
 }else{
  const fields=doc.getElementById('resynthesisControls'),top=editor.querySelector('.sourceBand');
  const actions=top.querySelector('.curveActions');
  moveControl(doc.getElementById('trackedWaveform').closest('label'),inline?top:fields,
   inline?actions:doc.getElementById('trackedLayout').closest('label'));
  moveControl(doc.getElementById('partialCountSelect').closest('label'),inline?top:fields,
   inline?actions:doc.getElementById('analysisStatus'));
 }
}
function layoutEditors(){
 if(layoutRunning)return;
 const rec=records.get(active),bridge=rec?.frame.contentWindow.hubBridge;
 // A live playback message can resize the plot mid-gesture. Space requests
 // a fresh fit when the Reverb gesture ends, even if no settings changed.
 if(!bridge||bridge.holdingCurveLayout)return;
 layoutRunning=true;
 try{
 const doc=rec.frame.contentDocument;document.body.dataset.hubDensity=doc.body.dataset.hubDensity=innerHeight<1000?'compact':'comfortable';doc.documentElement.style.setProperty('--hub-spatial-size',Math.max(180,Math.min(300,innerHeight-650))+'px');const canvas=doc.querySelector(['audio','timbre','spectral'].includes(active)?'#waveCanvas':'#curveCanvas');if(!canvas)return;
 if(active==='granular'||active==='oscillator')placeLabControls(active,doc);
 if(active==='timbre'||active==='space')alignLabParameters(active,doc);
 // Measure the Lab's minimum content, never its previous expanded height.
 doc.documentElement.style.setProperty('--hub-curve-height','170px');
 const scroll=rec.frame.contentWindow.scrollY,rect=canvas.getBoundingClientRect();
 const root=doc.querySelector('.app').getBoundingClientRect();
 const spatial=doc.querySelector('.spatialPanel')?.getBoundingClientRect();
 const minimum=Math.ceil(Math.max(root.bottom,rect.bottom,spatial?.bottom??0)+scroll);
 const beside=spatial&&spatial.left>=rect.right-1&&spatial.top<rect.bottom;
 const wave=$('wave'),wrap=$('lab-frame-wrap'),workspaceScroll=$('workspace-scroll');
 // Read both gutters before rounding. Separately rounded CSS widths can make
 // the Inspector and the curve alternate by one device pixel at 125% zoom.
 const gutters=workspaceScroll.getBoundingClientRect().width-$('workspace-content').getBoundingClientRect().width;
 const inset=Math.max(0,Math.round(gutters*devicePixelRatio/2)/devicePixelRatio);
 document.querySelector('main').style.setProperty('--hub-scrollbar-inset',inset+'px');
 const inputVisible=!$('input-body').hidden;
 const overhead=$('workspace-content').getBoundingClientRect().height-wave.getBoundingClientRect().height-wrap.getBoundingClientRect().height;
 editorBudget=Math.max((inputVisible?100:0)+minimum,Math.floor(workspaceScroll.clientHeight-overhead));
 if(inputVisible)waveHeight=Math.max(100,Math.min(editorBudget-minimum,Math.round(editorBudget*editorRatio)));
 frameHeight=editorBudget-(inputVisible?waveHeight:0);
 if(wrap.style.height!==frameHeight+'px')wrap.style.height=frameHeight+'px';
 if(wave.style.height!==waveHeight+'px')wave.style.height=waveHeight+'px';
 // When Spatial View is beside the curve, the plot can fill its share of the same row.
 const sideSpace=beside?Math.max(0,spatial.bottom-rect.bottom):0;
 const curveHeight=170+frameHeight-minimum+sideSpace;
 doc.documentElement.style.setProperty('--hub-curve-height',curveHeight+'px');
 bridge.resize();
 const split=$('split');split.setAttribute('aria-valuemin','100');split.setAttribute('aria-valuemax',String(editorBudget-minimum));split.setAttribute('aria-valuenow',String(waveHeight));split.setAttribute('aria-valuetext',`Source ${waveHeight} pixels; Lab ${frameHeight} pixels`);
 draw();
 }finally{layoutRunning=false;}
}

function onCurrent(v,restored){
 const newStage=v.current?.id!==entryStageId;
 // Keep the visible excerpt through volume and fade edits, including Undo/Redo.
 if(newStage||restored||packet?.channels[0].length!==v.current?.frames){
  setZoomLevel(1);
  viewStart=0;
 }
 if(newStage){entryStageId=v.current?.id;entrySignature=null;}
 auditionCache=null;
 void stopPlayback();
 outputPosition=0;lastClock=null;sourceCursor=0;
 lastId=v.current?.inputId;
 packet=session.packet();
 workspace=structuredClone(session.editorWorkspace||{});
 workspace.byLab??={};
 if(workspace.active&&workspace.active!==active)entrySignature=null;
 active=workspace.active||active;
 workspace.active=active;
 workspace.grainChannel=granularSourceMode(workspace.grainChannel);
 $('grain-channel').value=workspace.grainChannel;
 colorsData=null;
 peaks=packet?.channels[0].length?summarizeChannels(packet.channels):[];
 if(packet?.channels[0].length){
  const input=packet;
  analyzeSourceColors({sampleRate:input.sampleRate,length:input.channels[0].length,numberOfChannels:input.channels.length,getChannelData:i=>input.channels[i]},data=>{
   if(packet===input){colorsData=data;draw();}
  });
 }
 syncEditor();
}
function render(v){
 if(ready&&!v.activeJob&&session.hasLimitError){
  const spec=currentSpec();
  if(session.clearResolvedLimitError(active,spec,matchingOutput(spec)))v={...v,error:session.error,status:session.status};
 }
 if(v.activeJob&&!lastBusy)void stopPlayback();lastBusy=v.activeJob;const restored=v.restoreCount!==lastRestoreCount;if(restored){lastRestoreCount=v.restoreCount;entrySignature=null;outputGainStage=null;}if(restored||v.current?.inputId!==lastId)onCurrent(v,restored);sourceUI.render(v);$('input-name').textContent=packet?.name||v.current?.label||'Loading audio…';$('input-name').title=$('input-name').textContent;$('metadata').textContent=v.current?`${v.current.channels} ch · 48,000 Hz · ${(v.current.frames/48000).toFixed(3)}s`:'';$('length').textContent=v.current?fmt(v.current.frames/48000):'';paintStatus(v.status,v.activeJob);$('cancel').hidden=!v.activeJob;$('progress').hidden=!v.activeJob;$('progress').value=v.progress;$('frame-block').hidden=!v.activeJob;$('frame-block').textContent=v.status;renderSavedHistory($('history'),v,{names,colors,disabled:assetLoading||v.activeJob,select:id=>selectSavedStage(id).catch(showError),remove:id=>{if(ready&&!sourceUI.busy&&!assetLoading&&!currentBridge()?.busy?.())session.deleteSelectedStage(id)},undoRemove:undoStageDeletion,redoRemove:redoStageDeletion});panels.setChain(v);renderControls();draw();}
function eligibility(){const v=session.view();if(sourceUI.busy)return 'Applying source edit…';if(assetLoading)return 'Loading separate IR…';if(ready&&records.get(active)?.frame.contentWindow.hubBridge?.busy?.())return 'Preparing analysis or IR…';if(!ready)return editorFailure?.message||'Loading editor…';if(!v.current?.frames)return 'Open audio to begin';if(v.current.frames<4)return 'At least four source frames are required.';if(v.current.channels!==2)return 'Stereo input required.';const spec=records.get(active).frame.contentWindow.hubBridge.spec();if(!configuredOutputChannels(active,spec))return 'Choose Stereo 2ch, Quad 4ch or Octo 8ch.';if(active==='granular'&&!['mix','0','1'].includes($('grain-channel').value))return 'Choose Mono mix, Left or Right.';if(active==='oscillator'&&spec.settings.soundMode==='resynthesis'&&!spec.settings.analysisResult)return 'Analyzing current input…';return '';}
let blockedWarning = '';
function refreshWarnings(){
 const doc=ready ? records.get(active)?.frame.contentDocument : null;
 showWarnings($('import-error'), [session.error, editorFailure?.message, blockedWarning, ...editorWarnings(doc)]);
}
function renderControls(){
 const v=session.view(),preparing=sourceUI.busy||assetLoading||Boolean(ready&&currentBridge()?.busy?.());
 const gainOwner=session.reopened||session.current;
 if(gainOwner!==outputGainStage){outputGainStage=gainOwner;outputGain.value=entryOutputGain();updateOutputGain();}
 sourceUI.render({...v,activeJob:v.activeJob||preparing});
 for(const rec of records.values()){const body=rec.frame.contentDocument?.body;if(body)body.inert=v.activeJob||preparing||!ready;}
 for(const b of $('history').querySelectorAll('button'))b.disabled=v.activeJob||preparing;
 $('frame-block').hidden=!v.activeJob&&!preparing&&ready;
 $('frame-block').textContent=v.activeJob?v.status:assetLoading?'Loading separate IR…':preparing?'Preparing analysis…':editorFailure?'Editor unavailable · Retry editor':'Loading editor…';
 $('retry-editor').hidden=!editorFailure;$('retry-editor').disabled=v.activeJob||preparing;
 const originalActive=!v.current?.parentId&&!v.edit?.modified;
 $('restore-original').hidden=!v.current;
 $('restore-original').disabled=originalActive||preparing||v.activeJob;
 $('restore-original').setAttribute('aria-current',String(originalActive));
 for(const id of ['fade-in-tool','fade-out-tool']){
  $(id).disabled=preparing||v.activeJob||!v.edit||v.current?.frames<2;
 }
 $('file').disabled=preparing||v.activeJob;$('open-ir').disabled=preparing||v.activeJob;$('grain-channel').disabled=preparing||v.activeJob;
 for(const b of $('labs').children){b.setAttribute('aria-pressed',b.dataset.lab===active);b.disabled=v.activeJob||preparing;}
 let blocked='';try{blocked=eligibility();}catch(e){blocked=e.message;}
 blockedWarning = blocked && !blocked.endsWith('…') && blocked !== 'Open audio to begin' ? blocked : '';
 refreshWarnings();
 outputGain.disabled=v.activeJob||!!blocked&&!player.playing;
 controlBlocked=!!blocked;const state=transport.state(),pending=!!transport.pending;
 $('play').disabled=!pending&&!state.playing&&(v.activeJob||!!blocked||state.busy||state.disabled);
 $('play').dataset.icon=pending?'pending':state.playing?'pause':'play';
 $('play').setAttribute('aria-label',transport.pausing?(transport.pending.resume?'Cancel resume':'Resume after pause'):pending?'Cancel playback request':state.playing?'Pause':'Play');$('play').setAttribute('aria-busy',String(pending));
 $('seek').disabled=$('rewind').disabled=(pending&&!transport.pausing)||v.activeJob||!!blocked||state.busy;
 $('export').disabled=exporting||v.activeJob||(!usesSavedOutput()&&!!blocked)||!session.current?.packet.channels[0].length;refreshExportTitle();$('draft-state').hidden=(!dirty&&!sourceInputChanged())||!ready;$('granular-route').hidden=active!=='granular';
 let mode='';if(ready&&active==='oscillator')mode=currentBridge().spec().settings.soundMode;$('open-ir').hidden=mode!=='convolution';
 $('input-provenance').hidden=!v.inputLabel||v.inputLabel==='Original audio';
 $('input-provenance').textContent=v.inputLabel||'';
 const continueButton=$('continue-output');
 continueButton.hidden=!v.current||(!session.reopened&&!dirty&&!sourceInputChanged());
 continueButton.disabled=v.activeJob||switching||!!blocked;
 $('lab-status').textContent=blocked&&!blockedWarning?blocked:'';
}
async function prepareTarget(lab,candidate,valid,signal,retainedSpec=null){
 const rec=await getFrame(lab);if(!valid())return;
 rec.task=rec.task.catch(()=>{}).then(async()=>{
  if(!valid())return;const bridge=rec.frame.contentWindow.hubBridge;
  const defaults=structuredClone(rec.defaults);
  if(retainedSpec){
   if(lab==='space')defaults.dom.renderFormat.value=retainedSpec.format;
   if(lab==='granular')defaults.dom.formatSelect.value=retainedSpec.settings.format;
   if(lab==='granular'||lab==='oscillator')defaults.dom.durationInput.value=String(retainedSpec.settings.durationSeconds);
  }
  rec.loadedId=null;await bridge.stop();bridge.restore(defaults);
  bridge.meter?.setGainDb(0);
  await bridge.load(candidate.packet,{signal});if(!valid())return;
  if(lab==='granular')await bridge.routeSource(granularSourceMode(candidate.workspace.grainChannel));
  if(!valid())return;bridge.resize();candidate.workspace.byLab[lab]=bridge.snapshot();rec.loadedId=candidate.id;
 });await rec.task;
}
function canLeaveLab(){
 return !switching&&!session.job&&!assetLoading&&!sourceUI.busy&&!sourceUI.dragging&&!currentBridge()?.busy?.();
}
function hasPendingProcessing(){
 const bridge=currentBridge();
 return outputGain.valueAsNumber!==entryOutputGain()||reopenedInputChanged()||(bridge
  ? processingSignature(active,currentSpec(),bridge.snapshot())!==entrySignature
  : dirty);
}
function holdsCommittedOutput(processing){
 return ready&&!session.reopened&&session.committedLab===active&&!sourceInputChanged()
  &&(processing??processingSignature(active,currentSpec(),currentBridge().snapshot()))===entrySignature;
}
function bypassesLab(processing){
 return holdsCommittedOutput(processing)||Boolean(ready&&session.reopened?.recipe.bypassLab&&!sourceInputChanged()
  &&(processing??processingSignature(active,currentSpec(),currentBridge().snapshot()))===entrySignature);
}
function usesSavedOutput(changed=dirty,processing){
 if(holdsCommittedOutput(processing))return true;
 return !changed&&!!session.reopened;
}
function usesWorkingAudio(){
 const record=records.get('audio');
 return !session.reopened&&active==='audio'&&ready&&!dirty&&record.processingSignature===record.neutralSignature;
}
function auditionPlan(spec=currentSpec()){
 const processing=processingSignature(active,spec,currentBridge().snapshot());
 const plan=planForProcessing(processing);
 const bankLevelMatching=active==='timbre'&&!plan.saved&&!plan.inputOnly&&spec.settings.bankLevelMatching===true;
 return {...plan,bankLevelMatching};
}
function planForProcessing(processing){
 const gainDb=outputGain.valueAsNumber;
 const changed=processing!==entrySignature||gainDb!==entryOutputGain()||reopenedInputChanged();
 const committed=holdsCommittedOutput(processing);
 const inputOnly=bypassesLab(processing);
 const saved=usesSavedOutput(changed,processing)?session.current:null;
 // Gain alone must not switch neutral Audio into the transform renderer.
 const direct=!saved&&!inputOnly&&active==='audio'&&processing===records.get('audio').neutralSignature
  ?session.working.packet:null;
 return {key:(committed?'committed|':saved?'saved|':direct?'direct|':inputOnly?'input|':'rendered|')+processing,direct,saved,gainDb,committed,inputOnly};
}
// The paused waveform and clock must follow the same render as Play and WAV.
// Use the last synchronized settings here so UI ticks never clone the entire editor.
function currentPreview(){
 if(!ready||!auditionCache||auditionCache.working!==session.working||auditionCache.lab!==active)return null;
 const processing=records.get(active).processingSignature;
 return auditionCache.key===planForProcessing(processing).key?auditionCache:null;
}
function matchingOutput(spec){
 if(!auditionCache||auditionCache.bypass&&!auditionCache.inputOnly)return null;
 return auditionCache.working===session.working&&auditionCache.lab===active&&auditionCache.key===auditionPlan(spec).key
  ? auditionCache : null;
}
async function prepareAudition({live=false}={}){
 if(!ready&&usesSavedOutput())return {packet:session.current.packet,exportPacket:session.current.exportPacket,bypass:true};
 const blocked=eligibility();
 if(blocked)throw new Error(blocked);
 const working=session.working,lab=active;
 const {key,direct,saved,gainDb,committed,inputOnly,bankLevelMatching}=auditionPlan();
 const matches=output=>output?.working===working&&output.lab===lab&&output.key===key;
 if(matches(auditionCache))return auditionCache;
 if(matches(auditionRequest)&&!auditionRequest.controller.signal.aborted){
  if(!live)auditionRequest.live=false;
  return auditionRequest.promise;
 }
 auditionRequest?.controller.abort();
 const sameInput=()=>ready&&lab===active&&working===session.working;
 const controller=new AbortController(),request={working,lab,key,controller,live};
 auditionRequest=request;
 request.promise=(async()=>{
  try{
   let result;
   if(saved||direct||inputOnly){
    // Raw input needs its standard edges. A saved stage already has its own.
    const fade=!!direct&&session.directFade;
    const directOutput=await session.prepareDirectOutput(saved?.packet||direct||working.packet,fade,controller.signal);
    const exportPacket=saved?.exportPacket||inputOnly&&session.reopened?.recipe.exportPacket||undefined;
    if(exportPacket)directOutput.peak=await session.prepareDirectOutput(exportPacket,false,controller.signal).then(output=>output.peak);
    const gainReference=saved&&session.reopened?saved.outputGain:null;
    result={...directOutput,exportPacket,bypass:!!saved||!!direct,gainDb:committed||direct?0:gainDb,gainReference,inputOnly};
   }else{
    paintStatus(live?'Updating playback…':'Preparing output…',true);
    await currentBridge().prepareOutput?.();
    controller.signal.throwIfAborted();
    if(!sameInput()||key!==auditionPlan().key)throw new DOMException('Output changed','AbortError');
    result=await session.prepareOutputBase(lab,working.packet,currentSpec(),controller.signal,(_,message)=>{
     if(message&&auditionRequest===request&&!live)paintStatus(message,true);
    });
   }
   controller.signal.throwIfAborted();
   if(!sameInput()||(!request.live&&key!==auditionPlan().key))throw new DOMException('Output changed','AbortError');
   auditionCache={working,lab,key,bankLevelMatching,...result};
   if(session.hasLimitError&&key===auditionPlan().key
    &&session.clearResolvedLimitError(lab,currentSpec(),auditionCache))session.emit();
   return auditionCache;
  }finally{
   if(auditionRequest===request){
    auditionRequest=null;
    paintStatus(session.status,!!session.job);
   }
  }
 })();
 return request.promise;
}
async function leaveLab(transition,{captureSource=false}={}){
 if(!canLeaveLab())return false;
 const from=active,working=session.working;
 const sameInput=()=>active===from&&session.working===working&&!session.job&&!sourceUI.busy;
 switching=true;
 try{
  await stopPlayback();if(!sameInput())return false;
  // Read the final values even if the Lab's change notification is still queued.
  const outputGainDb=outputGain.valueAsNumber,pendingProcessing=hasPendingProcessing();
  const saveStage=pendingProcessing||captureSource&&sourceInputChanged();
  const directSource=saveStage&&ready&&!!auditionPlan().direct;
  const bypassLab=bypassesLab();
  if(saveStage){
   const blocked=eligibility();if(blocked){showError(new Error(blocked));return false;}
   const bridge=currentBridge();
   if(bridge.prepareOutput){
    await bridge.prepareOutput();if(!sameInput()||!ready)return false;
   }
  }
  saveWorkspace();
  return await transition(from,saveStage?currentSpec():null,outputGainDb,directSource,bypassLab);
 }finally{switching=false;renderControls();}
}
async function switchLab(lab){
 if(!names.includes(lab))throw new Error('Unknown Lab');
 if(!canLeaveLab())return false;
 if(lab===active){if(!ready)await syncEditor();return false;}
 const blocked=eligibility();if(blocked){showError(new Error(blocked));return false;}
 return leaveLab(async(from,spec,outputGainDb,directSource,bypassLab)=>{
  if(!ready)return false;
  const moved=await session.handoff(from,spec,workspace,lab,
   (candidate,valid,signal)=>prepareTarget(lab,candidate,valid,signal),{outputGainDb,prepared:spec?matchingOutput(spec):null,directSource,bypassLab});
  if(moved&&!spec&&active!==lab){
   workspace=structuredClone(session.editorWorkspace);
   active=lab;entrySignature=null;auditionCache=null;outputPosition=0;lastClock=null;
   await syncEditor();
  }
  return moved;
 });
}
async function selectSavedStage(id){
 const current=session.current;
 if(id===current?.id&&(!current.recipe||session.reopened)&&!hasPendingProcessing()&&!sourceInputChanged())return false;
 return leaveLab((from,spec,outputGainDb,directSource,bypassLab)=>{
  if(spec)return session.handoff(from,spec,workspace,'audio',null,{
   outputGainDb,restoreId:id,prepared:matchingOutput(spec),directSource,bypassLab,
   confirmDiscard:()=>window.confirm('This draft exceeds the CurveLab audio limit. Discard it and open the selected stage?')
  });
  return session.restore(id);
 },{captureSource:true});
}
async function continueFromOutput(){
 const button=$('continue-output'),hadFocus=document.activeElement===button;
 return leaveLab(async(lab,spec,outputGainDb,directSource,bypassLab)=>{
  if(!ready||(!session.reopened&&!spec))return false;
  let reusedEditor=false;
  const retainedSpec=spec||currentSpec();
  const moved=await session.handoff(lab,spec,workspace,lab,(candidate,valid,signal)=>{
   reusedEditor=true;
   ready=false;
   return prepareTarget(lab,candidate,valid,signal,retainedSpec);
  },{outputGainDb,prepared:spec?matchingOutput(spec):null,directSource,bypassLab,continueOutput:true});
  if(!moved&&reusedEditor){
   // Preparing the next input reused the current iframe. Restore its previous draft on failure or cancellation.
   records.get(lab).loadedId=null;
   await syncEditor();
  }
  if(moved&&hadFocus&&(document.activeElement===button||document.activeElement===document.body))$('wave').focus({preventScroll:true});
  return moved;
 },{captureSource:true});
}
$('continue-output').onclick=()=>continueFromOutput().catch(showError);
for (const [index, lab] of names.entries()) {
 const button = document.createElement('button');
 button.textContent = title(lab);
 button.dataset.lab = lab;
 button.style.setProperty('--lab-color', colors[index]);
 button.onclick = () => switchLab(lab).catch(showError);
 $('labs').append(button);
 controlHelp.registerLabTab(button, lab);
}
function watchLabEdits(lab,rec){
 let timer=0;
 const schedule=()=>{
  if(timer||active!==lab||!ready)return;
  timer=setTimeout(()=>{
   timer=0;
   if(active===lab&&ready&&records.get(lab)===rec)syncLabSettings(rec);
  },50);
 };
 const doc=rec.frame.contentDocument;
 // Listen to the visible editor directly as well: cross-window notifications
 // can carry a different window wrapper in some WebKit contexts.
 doc.addEventListener('change',schedule);
 doc.addEventListener('pointerup',event=>{if(event.target.tagName==='CANVAS')schedule();});
 doc.addEventListener('click',event=>{
  if(!event.target.closest?.('button'))return;
  // A new group can be wider than the previous one. Position it before
  // the first paint, independently of the deferred sound settings update.
  if(lab==='timbre'&&active===lab)alignLabParameters(lab,doc);
  schedule();
 });
 doc.addEventListener('input',()=>{if(player.playing)schedule();});
 doc.addEventListener('pointermove',event=>{if(player.playing&&event.buttons===1&&event.target.tagName==='CANVAS')schedule();});
}
function syncLabSettings(rec){
 if(!ready||session.job)return;
 const snap=currentBridge().snapshot(),key=signature(snap);
 if(key===rec.signature)return;
 rec.signature=key;
 const spec=currentSpec(),duration=controlledDuration(active,spec);
 const durationChanged=duration!==rec.outputDuration;
 rec.outputDuration=duration;
 if(durationChanged&&Number.isFinite(duration)&&duration>0
  &&session.error==='Choose an Output Duration above 0 sec.')session.error='';
 const processing=processingSignature(active,spec,snap);
 const changed=processing!==rec.processingSignature;
 rec.processingSignature=processing;
 refreshDraft();saveWorkspace();fitEditor();
 if(changed){
  let stopForDuration=durationChanged;
  if(durationChanged&&transport.pending?.kind==='play'&&!player.playing){
   // A delayed editor notification must not stop a Play already using the new duration.
   const key=auditionPlan(spec).key;
   stopForDuration=![auditionRequest,auditionCache].some(output=>
    output?.key===key&&output.lab===active&&output.working===session.working);
  }
  if(stopForDuration||(!player.playing&&!transport.pending))void invalidateAudition();else queueLiveOutput();
  session.touch();session.status='Settings updated';session.emit();
 }
 else renderControls();
}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin)return;
 const rec=records.get(active);
 if(e.source!==rec?.frame.contentWindow)return;
 if(e.data?.hub==='layout'){fitEditor();return;}
 if(e.data?.hub==='activity'){renderControls();queueLiveOutput();return;}
 if(e.data?.hub==='play'){togglePlay();return;}
 if(e.data?.hub==='changed')syncLabSettings(rec);
});
function currentSpec(){const spec=currentBridge().spec();if(active==='granular')spec.sourceChannel=granularSourceMode($('grain-channel').value);return spec;}
async function run(){const blocked=eligibility();if(blocked){showError(new Error(blocked));return false;}await stopPlayback();await currentBridge()?.prepareOutput?.();saveWorkspace();return session.run(active,currentSpec(),workspace,false);}
$('retry-editor').onclick=()=>syncEditor();
$('cancel').onclick=()=>{void stopPlayback();session.cancel()};
$('grain-channel').onchange=()=>{
 const bridge=currentBridge(),rec=records.get('granular');
 if(!bridge||active!=='granular')return;
 const source=granularSourceMode($('grain-channel').value),working=session.working;
 rec.processingSignature=processingSignature(active,currentSpec(),bridge.snapshot());
 refreshDraft();saveWorkspace();queueLiveOutput();session.touch();
 rec.task=rec.task.catch(()=>{}).then(async()=>{
  if(currentBridge()!==bridge||working!==session.working||source!==$('grain-channel').value)return;
  await bridge.routeSource(source);
  if(currentBridge()===bridge){lastClock=null;updateTransport();}
 });
 rec.task.catch(showError);
};
$('open-ir').onclick=()=>$('ir-file').click();
$('ir-file').onchange=async()=>{
 const file=$('ir-file').files[0];if(!file)return;
 assetLoading=true;stopPlayback();session.touch();renderControls();
 try{
  await records.get('oscillator').frame.contentWindow.hubBridge.loadIR(file);
  workspace.irAssetId=++irAssetSerial;
  const record=records.get(active);
  record.processingSignature=processingSignature(active,currentSpec(),currentBridge().snapshot());
  refreshDraft();saveWorkspace();
  if(irFailure?.serial===session.serial&&irFailure.message===session.error)session.error='';
  irFailure=null;
  session.status='Separate IR ready · Resynthesis source unchanged';
 }catch(e){
  showError(e);
  irFailure={message:session.error,serial:session.serial};
 }finally{
  assetLoading=false;$('ir-file').value='';session.emit();fitEditor();
 }
};
async function stopPlayback(){await transport.stop();paintStatus(session.status,!!session.job);}
function togglePlay(){if(!session.job&&!$('hub-info').open)void transport.toggle();}
$('play').onclick=togglePlay;$('rewind').onclick=()=>void transport.seek(0);$('seek').oninput=()=>void transport.seek(Number($('seek').value)/1000);
$('stop').onclick=()=>{
 if(session.job)return;
 outputPosition=0;
 void stopPlayback();
};
function updateTransport(){
 if($('monitor-loop').getAttribute('aria-pressed')!==String(player.loop))$('monitor-loop').setAttribute('aria-pressed',String(player.loop));
 const state=transport.state();
 $('clock-elapsed').textContent=fmt(state.seconds||0);
 $('clock-duration').textContent=fmt(state.duration||0);
 const seek=$('seek');
 seek.value=state.duration?state.seconds/state.duration*1000:0;
 seek.style.setProperty('--range-progress',`${Number(seek.value)/10}%`);
 $('play').classList.toggle('playing',!!state.playing);$('live-state').hidden=!state.playing;
 $('live-state').textContent=liveDirty||liveUpdating||player.replacement?'Updating output…':player.output?.exportPacket?'Stereo Preview':'WAV output';
 const pending=!!transport.pending,busy=!!session.job||assetLoading||!ready;
 $('play').dataset.icon=pending?'pending':state.playing?'pause':'play';
 $('play').setAttribute('aria-label',transport.pausing?(transport.pending.resume?'Cancel resume':'Resume after pause'):pending?'Cancel playback request':state.playing?'Pause':'Play');
 $('play').disabled=!pending&&!state.playing&&(busy||controlBlocked||state.busy||state.disabled);
 $('seek').disabled=$('rewind').disabled=(pending&&!transport.pausing)||busy||controlBlocked||state.busy;
 $('stop').disabled=!!session.job||(!pending&&!state.playing&&!state.seconds);
 const bridge=currentBridge();
 if(bridge&&(lastClock?.bridge!==bridge||lastClock.seconds!==state.seconds)){
  lastClock={bridge,seconds:state.seconds};
  if(active==='audio'&&usesWorkingAudio()){
   bridge.displayTime(state.seconds);
   sourceCursor=Math.round(state.seconds*48000);
  }else{
   bridge.displayTime(state.seconds);
   const sourceSeconds=bridge.transport.state().sourceSeconds;
   if(Number.isFinite(sourceSeconds))sourceCursor=Math.round(sourceSeconds*48000);
  }
  draw();
 }
 if(ready)syncRangeFill(records.get(active)?.range);
 panels.updateInspector(ready?records.get(active)?.frame.contentDocument:null,title(active),ready);
 let output=null,gain=1;
 if(ready&&!session.job&&!switching){
  const preview=currentPreview();
  const rendered=preview?.exportPacket||preview?.packet;
  if((state.playing||transport.pausing)&&player.output?.working===session.working&&player.output.lab===active){
   output=player.output;
   gain=player.gain;
  }else if(preview&&rendered.channels.length===selectedWavChannels){
   output=preview;
   gain=playbackGain(output);
  }else if(usesSavedOutput()&&outputGain.valueAsNumber===entryOutputGain()){
   // The stored samples already include the stage's applied gain.
   output=session.current;
  }
 }
 const canPrepare=ready&&!controlBlocked&&!session.job&&!assetLoading&&!switching;
 panels.updateResult(output,state.seconds,gain,{canPrepare,preparing:canPrepare&&!!auditionRequest});
 const analyzed=output?.exportPacket||output?.packet;
 panels.updateAnalysis(analyzed||packet, analyzed?state.seconds:sourceCursor/48000, analyzed?gain:1, analyzed?'Output':'Input');
}
async function previewOutput(){
 if(!ready||controlBlocked||session.job||assetLoading||switching)return;
 try{
  // Read the visible controls before the queued editor change can invalidate this request.
  syncLabSettings(records.get(active));
  await prepareAudition();
 }
 catch(error){if(error.name!=='AbortError')showError(error);}
 finally{updateTransport();}
}
connectOutputMeter($('output-meter'),()=>ready&&!session.job?auditionBridge:null);
setInterval(updateTransport,100);
window.addEventListener('keydown',e=>{if($('hub-info').open||e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;if(e.code==='Space'&&!e.target.closest?.('input,select,textarea,summary,a,[contenteditable],#workspace-header,.workspace-fold,#inspect-close,#stop,#result-mode,#monitor-loop,#continue-output,#source-reverse,#source-select,#fade-in-tool,#fade-out-tool')){e.preventDefault();if(!e.repeat)togglePlay();}});
async function decode(file){const bytes=await readAudioFile(file,48000),ctx=new OfflineAudioContext(2,1,48000),b=await ctx.decodeAudioData(bytes);await validateAudioBuffer(b);if(![1,2].includes(b.numberOfChannels))throw new Error('Multichannel file: open a mono or stereo file. Previous audio retained.');const channels=Array.from({length:b.numberOfChannels},(_,i)=>{const c=new Float32Array(b.length);b.copyFromChannel(c,i);return c;});if(channels.length===1)channels.push(channels[0].slice());return {name:file.name,sampleRate:b.sampleRate,channels};}
$('file').onchange=()=>{const f=$('file').files[0];if(f){saveWorkspace();stopPlayback();session.load(()=>decode(f));}$('file').value=''};function loadDefaultSample(){return session.load(async()=>{const r=await fetch('labs/audio/assets/audio/bach-prelude-72bpm.mp3');if(!r.ok)throw new Error('Sample unavailable');return decode(new File([await r.blob()],'Bach Prelude.mp3'));});}
$('restore-original').onclick=()=>{
 const original=session.original();if(!original||session.job)return;
 saveWorkspace();void stopPlayback();
 if(session.restore(original.id))$('wave').focus({preventScroll:true});
};
$('export').onclick=async()=>{
 if(exporting||session.job||(!ready&&!usesSavedOutput())||!session.current?.packet.channels[0].length)return;
 // Commit the visible editor snapshot before its queued change message can cancel this request.
 if(ready)syncLabSettings(records.get(active));
 const stage=session.current,working=session.working,lab=active;
 exporting=true;
 $('export').setAttribute('aria-busy','true');
 renderControls();
 try{
  const output=await prepareAudition();
  if(session.current!==stage||session.working!==working||active!==lab)return;
  if(ready&&output.key!==auditionPlan().key)return;
  const gain=outputGain.valueAsNumber;
  const {packet:p}=output.bypass&&gain===output.gainDb?{packet:output.exportPacket||output.packet}
   :await session.finishOutput(output,gain,undefined,{preserve:true,wavOnly:true});
  if(session.current!==stage||session.working!==working||active!==lab||gain!==outputGain.valueAsNumber
   ||ready&&output.key!==auditionPlan().key)return;
  let clipped=0;
  for(const channel of p.channels)for(const sample of channel)if(Math.abs(sample)>1)clipped++;
  if(clipped&&!confirm(`The output contains ${clipped} samples above full scale. Playback and 24-bit WAV clip these samples. Continue?`))return;
  const blob=encodeWav(p.channels,p.sampleRate,{bitDepth:24,dither:false});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;
  a.download=p===stage.packet||p===stage.exportPacket?'CurveLab-'+stage.id+'.wav':'CurveLab-'+lab+'-output.wav';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  session.status=`WAV exported · ${p.channels.length}ch · 48 kHz / 24-bit`;session.emit();
 }catch(e){if(e.name!=='AbortError')showError(e);}
 finally{exporting=false;$('export').removeAttribute('aria-busy');renderControls();}
};
function viewRange(){const n=packet?.channels[0].length||0,span=Math.max(1,Math.round(n/zoom));viewStart=Math.max(0,Math.min(viewStart,Math.max(0,n-span)));return {start:viewStart,end:Math.min(n,viewStart+span)};}
function setZoomLevel(value){
 zoom=Math.max(1,Math.min(64,value));
 $('zoom-factor').textContent=zoom+'×';
 const overview=$('overview');
 $('input-body').toggleAttribute('data-zoomed',zoom>1);
 if(zoom===1&&document.activeElement===overview&&!overview.offsetHeight)$('wave').focus({preventScroll:true});
}
function setZoom(z){const v=viewRange(),center=(v.start+v.end)/2;setZoomLevel(z);viewStart=Math.round(center-(packet?.channels[0].length||0)/zoom/2);draw();}
$('zoom-in').onclick=()=>setZoom(zoom*2);$('zoom-out').onclick=()=>setZoom(zoom/2);$('zoom-fit').onclick=()=>{setZoomLevel(1);viewStart=0;draw()};let navigating=false;
window.addEventListener('keydown', e => {
 const zoomIn = e.key === '+' || e.key === '=';
 if (!zoomIn && e.key !== '-' && e.key !== '−') return;
 if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
 if (document.querySelector('dialog[open]') || $('input-body').hidden || !packet || navigating || sourceUI.dragging) return;
 const target = e.target;
 if (target !== document.body && !target.closest?.('.source')) return;
 if (target.matches?.('input, select, textarea') || target.isContentEditable) return;
 e.preventDefault();
 $(zoomIn ? 'zoom-in' : 'zoom-out').click();
});
function pan(e){const r=$('overview').getBoundingClientRect(),n=packet?.channels[0].length||0;viewStart=Math.round((e.clientX-r.left)/r.width*n-n/zoom/2);draw();}$('overview').onpointerdown=e=>{if(e.button!==0)return;navigating=true;$('overview').setPointerCapture(e.pointerId);pan(e)};$('overview').onpointermove=e=>{if(navigating)pan(e)};$('overview').onpointerup=$('overview').onpointercancel=()=>navigating=false;$('overview').onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const n=packet?.channels[0].length||0;viewStart=e.key==='Home'?0:e.key==='End'?n:viewStart+(e.key==='ArrowRight'?1:-1)*n/zoom*.1;draw();};
let raster=null,rasterKey='';function draw(){if(!session||!sourceUI||$('input-body').hidden||document.hidden)return;const cv=$('wave'),r=cv.getBoundingClientRect(),d=devicePixelRatio||1,v=viewRange(),n=packet?.channels[0].length||0,key=[lastId,v.start,v.end,r.width,r.height,d,!!colorsData].join(':');if(!raster||key!==rasterKey){raster=document.createElement('canvas');raster.width=Math.max(1,Math.round(r.width*d));raster.height=Math.max(1,Math.round(r.height*d));const ctx=raster.getContext('2d');if(packet&&n&&colorsData){const subset=zoom===1?peaks:summarizeChannels(packet.channels.map(c=>c.subarray(v.start,v.end)));paintWaveform(ctx,{width:r.width,height:r.height,left:64,right:12,position:-1,sampleCount:v.end-v.start,peaks:subset,referencePeak:peakOf(peaks),duration:(v.end-v.start)/48000,timeOffset:v.start/48000,graphiteTicks:waveformDivisions(r.width-76),colors:colorsData,colorStart:v.start/n,colorEnd:v.end/n});}else{ctx.fillStyle='#191b1c';ctx.fillRect(0,0,raster.width,raster.height);}rasterKey=key;}cv.width=raster.width;cv.height=raster.height;const ctx=cv.getContext('2d');ctx.drawImage(raster,0,0);ctx.scale(d,d);sourceUI.paint(ctx,r.width,r.height,session.view());if(n&&sourceCursor>=v.start&&sourceCursor<=v.end){const x=64+(sourceCursor-v.start)/Math.max(1,v.end-v.start)*(r.width-76);ctx.strokeStyle='#edf5fa';ctx.beginPath();ctx.moveTo(x,24);ctx.lineTo(x,r.height-19);ctx.stroke();}overviewPaint({peaks,colors:colorsData,referencePeak:peakOf(peaks)});$('viewport').style.left=(n?v.start/n*100:0)+'%';$('viewport').style.width=(n?(v.end-v.start)/n*100:100)+'%';$('overview').setAttribute('aria-valuenow',String(n?Math.round(v.start/n*100):0));$('overview').setAttribute('aria-valuetext',`${(v.start/48000).toFixed(2)} to ${(v.end/48000).toFixed(2)} seconds`);}
function size(h){const limit=Number($('split').getAttribute('aria-valuemax'))||editorBudget-300;const next=Math.max(100,Math.min(limit,h));if(next===waveHeight)return;editorRatio=next/editorBudget;fitEditor();}
let resizeDrag=null;const split=$('split');
function resetEditorHeight(){
 editorRatio=0;
 fitEditor();
}
function moveDivider(event){
 if(resizeDrag?.id===event.pointerId)size(resizeDrag.height+event.clientY-resizeDrag.y);
}
split.onpointerdown=event=>{
 if(event.button!==0||resizeDrag)return;
 split.setPointerCapture(event.pointerId);
 resizeDrag={id:event.pointerId,y:event.clientY,height:waveHeight,ratio:editorRatio};
 event.preventDefault();
 split.focus({preventScroll:true});
};
split.onpointermove=moveDivider;
split.onpointerup=event=>{
 if(resizeDrag?.id!==event.pointerId)return;
 // Browsers can coalesce the last move into pointerup.
 moveDivider(event);
 resizeDrag=null;
};
function cancelResize(){
 if(!resizeDrag)return;
 const {id,ratio}=resizeDrag;
 resizeDrag=null;
 editorRatio=ratio;
 if(split.hasPointerCapture(id))split.releasePointerCapture(id);
 fitEditor();
}
split.onpointercancel=split.onlostpointercapture=event=>{
 if(resizeDrag?.id===event.pointerId)cancelResize();
};
split.ondblclick=resetEditorHeight;
split.onkeydown=event=>{
 if(event.altKey||event.ctrlKey||event.metaKey||event.isComposing)return;
 if(event.key==='Escape'&&resizeDrag){event.preventDefault();cancelResize();return;}
 if(resizeDrag||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
 event.preventDefault();
 if(event.key==='Home')resetEditorHeight();
 else if(event.key==='End')size(Number(split.getAttribute('aria-valuemax'))||waveHeight);
 else size(waveHeight+(event.key==='ArrowDown'?16:-16));
};
window.addEventListener('blur',cancelResize);
// Coalesce layout work. Observe only available space and non-canvas chrome;
// never feed the expanded Lab canvas height back into its own minimum.
const layoutObserver=new ResizeObserver(fitEditor);
layoutObserver.observe($('input-actions'));
for(const element of [$('workspace-scroll'),$('workspace-top'),document.querySelector('.source .bar'),$('overview'),document.querySelector('.edit-controls'),$('edit-help'),$('chain-panel'),$('result-panel'),$('labs'),document.querySelector('.route')])layoutObserver.observe(element);
new ResizeObserver(draw).observe($('wave'));
window.addEventListener('resize',fitEditor);
render(session.view());syncEditor();void loadDefaultSample();window.addEventListener('pagehide',()=>{editorLoadController?.abort();session.cancel();void stopPlayback();for(const r of records.values())void r.frame.contentWindow.hubBridge?.stop()});
if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).has('test'))window.hubTest={session,transport,player,togglePlay,records,decode,run,switchLab,get active(){return active},get ready(){return ready},get workspace(){return workspace},get packet(){return packet},saveWorkspace};

function applySharedTool(tool){if(ready){currentBridge()?.setEditingTool(tool||'pen');saveWorkspace();const rec=records.get(active);if(rec)rec.signature=signature(currentBridge().snapshot());}}
for(const [id,tool]of [['source-pen','pen'],['source-eraser','eraser']])$(id).onclick=()=>sourceUI.setTool(sourceUI.tool===tool?null:tool);
$('source-select').onclick=()=>sourceUI.setTool(null);
// Match the Mac starter length. Revisiting a fade only reveals its handle.
for(const [edge,side] of [['in','fadeIn'],['out','fadeOut']]){
 const button=$('fade-'+edge+'-tool');
 button.onclick=async()=>{
  if(button.disabled||sourceUI.dragging||!sourceUI.setTool(null))return;
  const view=session.view(),{start,end}=viewRange();
  if(!view.edit||!view.current)return;
  if(!view.edit[side]){
   const starter=Math.min((end-start)*.008,view.current.sampleRate*.08);
   try{await session.edit(side,Math.max(1,Math.round(starter)));}
   catch(error){showError(error);return;}
  }
  const next=session.view();
  if(!next.edit||next.current?.id!==view.current.id||session.job)return;
  const at=edge==='in'?next.edit.fadeIn:next.current.frames-next.edit.fadeOut;
  if(at<start||at>end)viewStart=Math.round(at-(end-start)/2);
  draw();
  if(document.activeElement===button||document.activeElement===document.body)
   $('fade-'+edge+'-handle').focus({preventScroll:true});
 };
}
function wavChannels(){
 if(usesSavedOutput())return session.current?.exportPacket?.channels.length??2;
 if(ready&&(active==='space'||active==='granular'))return configuredOutputChannels(active,currentBridge().spec())??2;
 return 2;
}
function refreshExportTitle() {
 const channels=wavChannels(),button=$('export');
 selectedWavChannels=channels;
 const format=$('workspace-format');
 format.textContent=({1:'Mono',2:'Stereo',4:'Quad',8:'Octo'})[channels]||channels+' ch';
 format.title=`WAV · ${channels} ch · 48 kHz / 24-bit`;
 $('export-label').textContent=channels>2?`Download WAV · ${channels}ch`:'Download WAV';
 $('export-format').textContent=channels>2?`${channels}ch`:'';
 $('export-format').hidden=channels<=2;
 button.title=channels>2?`24-bit WAV · ${channels}ch`
  :tooltipLanguage.text('hub.export','Download the same output that Play uses, as a 24-bit WAV.');
}
tooltipLanguage.subscribe(() => {
 const view = session.view();
 refreshExportTitle();
 refreshSavedHistoryTitles($('history'), view);
 draw();
});
connectHubHelp($('hub-info'),$('hub-info-button'), code => void tooltipLanguage.select(code));

function paintStatus(message,busy=false){const text=['Input ready','Settings updated'].includes(message)||(session.error && message?.includes(session.error))?'':message;$('status').textContent=text;$('status').closest('.status-line').hidden=!text&&!busy;}

function undoStageDeletion(){
 if(!ready||sourceUI.busy||assetLoading||currentBridge()?.busy?.()||session.job||!session.deletedStages.length)return;
 saveWorkspace();
 if(session.undoStageDeletion())$('history').querySelector('[aria-current="step"]')?.focus({preventScroll:true});
}

function redoStageDeletion(){
 if(!ready||sourceUI.busy||assetLoading||currentBridge()?.busy?.()||session.job)return;
 session.redoStageDeletion();
}
