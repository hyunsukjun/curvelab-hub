# CurveLab

[Open the public prototype](https://hyunsukjun.github.io/curvelab-hub/). This prototype is updated through the repository’s main branch.

CurveLab brings Audio, Timbre, Space, Granular, Spectral, and Oscillator into one browser workspace. Load an audio file, edit its source waveform, and move between labs. Switching labs carries the working audio forward and adds a Sound Chain stage only when the processing settings have changed.

Use the transport's loop button to repeat the complete preview. Looping starts off and does not change the exported WAV or the Sound Chain. In Input, choose the selection tool to seek or mark a region. The two fade tools start a short fade or bring its existing handle into view. Press Home on the focused handle to clear that fade. **100%** fits the entire source.

Press **I** to toggle the Inspector. Spectrum follows the playhead. Sonogram shows a sampled overview across the file. The caption identifies the signal being analysed, either the available output or the working input. Each frequency band shows its strongest channel. Use the Waveform button in Output to see the same analysis on the output timeline. The overview samples 160 positions and may miss brief events in long files. Analysis runs locally and is for display only.

The web edition currently uses the name CurveLab. When the Mac standalone edition launches, the planned web edition name is CurveLab for Web.

Serve this directory over HTTP from localhost or over HTTPS. Open its index page in a browser.

```sh
python3 -m http.server 8934 --bind 127.0.0.1
```

Open http://127.0.0.1:8934/ in Brave. Processing takes place in the browser. History lives in memory and ends when the page closes or reloads. The Sound Chain shows which source and stages each branch came from. Select a saved stage to reopen its input and settings for editing. Revising it creates a branch from the same input. Use **Process from Here** to start another pass in the same lab using the current result as the new input. Unsaved changes are saved first; previous stages are kept. After Process from Here, playback and WAV use the committed output until the source or Lab processing settings change. Channel and synthesis-duration controls retain the committed settings. Gain alone adjusts that output without an extra Lab pass, including when that Gain-only stage is reopened. Source-only edits can also be committed with Process from Here and are saved before selecting a Sound Chain stage. Ordinary unchanged Lab tab switches carry the current source edits without adding a stage. In Edit Audio, **Reverse** reverses the entire current working audio regardless of selection or zoom. Current source volume and fades are included in the reversed audio; their controls start neutral afterward. Undo restores the previous audio and source controls. Space and Granular offer 2-, 4-, and 8-channel WAV output. Playback and the next Lab share the stereo mix from the same result. An unchanged saved stage exports its stored channel format, and an edited stage exports the latest processed output. See the in-app information panel for file limits and keyboard shortcuts.

The initial release candidate comes from the local 2026-11-07 history checkpoint. Muted Brave verification covered native playback across all six labs, history selection, WAV sample comparisons, and three viewport sizes. Listening and other browsers remain outside this verification.
