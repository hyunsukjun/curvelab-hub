export default {
  "timbre.bankModeHelp": ["Bandpass Bank", "複数の狭い帯域を並列に通します。Countは帯域数、Layoutは間隔を設定します。"],
  "timbre.bankSpacingHelp": ["間隔", "中央は選択した配置、上端は各帯域の間隔が10 Hz、下端は元の間隔の2倍です。最初の帯域は基準周波数に固定されます。"],
  "timbre.bankQHelp": ["Q · Round / Focused / Sharp", "Qを上げると各中心周波数の周りの通過帯域が狭くなります。"],
  "timbre.resonatorModeHelp": ["Resonator", "Countで共鳴点の数、Layoutでその間隔を設定します。"],
  "timbre.resonatorFrequencyParamHelp": ["Frequency · Bandpass Bank 20 Hz–6 kHz / Resonator 60 Hz–6 kHz", "全体の基準周波数を移動します。"],
  "timbre.resonatorDecayParamHelp": ["Decay · 0.03–2 s","各共鳴モードが約60 dB減衰する時間を設定します。入力が続くと音はより長く続くことがあります。"],
  "timbre.resonatorMixParamHelp": ["Mix · 0–100%", "原音と処理音を混ぜます。100%で処理音のみになります。"],
  "timbre.resonatorCount": "中心周波数の数を選びます。",
  "timbre.resonatorPreset": "Spacing の中央では、Harmonic は基準周波数の整数倍、Odd Harmonics は奇数倍、Multiplier は 1・1.5・2・2.5 倍の繰り返しです。",
  "source.source-select": "Input の波形をクリックするとカーソルを移動し、ドラッグすると範囲を選択できます。",
  "source.source-pen": "元音声の波形では音量ポイント、Labではカーブポイントを編集します。もう一度クリックすると範囲選択に戻ります。",
  "source.source-eraser": "音量ポイントまたはカーブポイントを削除します。音声範囲は保持されます。",
  "source.fade-in-tool": "波形上のフェードインのハンドルを選択します。フェードインがない場合は短いフェードインを追加します。Home キーでリセットできます。",
  "source.fade-out-tool": "波形上のフェードアウトのハンドルを選択します。フェードアウトがない場合は短いフェードアウトを追加します。Home キーでリセットできます。",
  "source.source-reverse": "現在の音量とフェードを含め、作業用音声全体を逆向きにします。選択範囲やズームで処理範囲は制限されません。取り消しで元に戻せます。",
  "source.zoom-out": "元音声の波形をより広い範囲で表示します。",
  "source.zoom-in": "元音声の波形の狭い範囲を拡大します。",
  "source.zoom-fit": "元音声の波形全体を表示します。",
  "source.undo-edit": "元音声の直前の編集を取り消します。",
  "source.redo-edit": "元音声で最後に取り消した編集をやり直します。",
  "source.volume-reset": "元音声の音量エンベロープを 0 dB に戻します。",
  "source.delete": "元音声の選択範囲を削除し、残った部分をつなぎます。",
  "tab.audio": "再生速度・ピッチ・ステレオパンを調整します。",
  "tab.timbre": "フィルターとエフェクトチェーンで音色を整えます。",
  "tab.space": "空間内で音を動かし、距離とリバーブを調整します。",
  "tab.granular": "元音声の短いグレインを組み合わせて音を作ります。",
  "tab.spectral": "元音声の周波数成分を変形します。",
  "tab.oscillator": "時間とともに変化する部分音を使って、作業中の音声を再合成します。",
  "tab.handoff": "処理設定を変更した場合は、Lab の切り替え時に新しいステージが保存されます。",
  "lab.clearCurrent": "選択中のカーブを既定値に戻します。",
  "audio.resetButton": "速度・ピッチ・パンのカーブを既定値に戻します。",
  "audio.stretchHelp": [
    "速度 · −4×〜+4×",
    "ソースの再生速度を変えます。負の値では逆再生し、0ではソース位置を固定します。"
  ],
  "audio.pitchHelp": [
    "ピッチ · −2400〜+2400 セント",
    "ピッチを最大2オクターブ上下します。1200セントで1オクターブです。"
  ],
  "audio.panHelp": [
    "パン · 左 / 右",
    "音をステレオ定位内で動かします。上が左、中央がセンター、下が右です。"
  ],
  "timbre.resetButton": "すべてのカーブを既定値に戻し、全エフェクトをオフにして、エフェクトチェーンを空にします。",
  "timbre.lowpassModeHelp": [
    "ローパス · 40 Hz〜18 kHz",
    "カットオフ周波数を設定し、それより高い周波数を減衰させます。処理時のサンプルレートが低いと上限も下がります。"
  ],
  "timbre.highpassModeHelp": [
    "ハイパス · 40 Hz〜18 kHz",
    "カットオフ周波数を設定し、それより低い周波数を減衰させます。処理時のサンプルレートが低いと上限も下がります。"
  ],
  "timbre.bandpassModeHelp": [
    "バンドパス",
    "中心周波数の周辺帯域を通します。中心周波数と帯域幅は別々に設定します。"
  ],
  "timbre.combModeHelp": [
    "コムフィルター",
    "原音と、遅延してフィードバックした信号を組み合わせ、共鳴するコムフィルターを作ります。"
  ],
  "timbre.flangerModeHelp": [
    "フランジャー",
    "短い遅延時間を変調して、コムフィルターのノッチを動かします。遅延・深さ・速さ・フィードバック・ミックスを調整できます。"
  ],
  "timbre.chorusModeHelp": [
    "コーラス",
    "遅延したボイスを変調して音に厚みを加えます。遅延・深さ・速さ・ミックスを調整できます。"
  ],
  "timbre.delayModeHelp": [
    "ディレイ",
    "繰り返すエコーを作ります。ディレイ時間・フィードバック・ミックスを調整できます。"
  ],
  "timbre.bandpassCenterParamHelp": [
    "中心周波数 · 40 Hz〜18 kHz",
    "バンドパスフィルターの中心を移動します。処理時のサンプルレートが低いと上限も下がります。"
  ],
  "timbre.bandpassWidthParamHelp": [
    "帯域幅 · 0〜100%",
    "通過帯域を広げます。0%は狭く (Q 12)、100%は広く (Q 0.5) なります。どの幅でもフィルターは有効です。"
  ],
  "timbre.combDelayParamHelp": [
    "コムの遅延 · 0.5〜100 ms",
    "コムフィルターの共鳴間隔を決める遅延時間を設定します。"
  ],
  "timbre.combFeedbackParamHelp": [
    "コムのフィードバック · 0〜0.95",
    "遅延した信号の一部を遅延回路に戻します。値が高いほど共鳴が長く続きます。"
  ],
  "timbre.combMixParamHelp": [
    "コムの適用量 · 0〜100%",
    "0%は原音、100%はコムフィルターで処理した音です。処理音には原音と遅延音が含まれます。"
  ],
  "timbre.flangerDelayParamHelp": [
    "フランジャーの遅延 · 0.5〜10 ms",
    "変調で掃引する遅延時間の中心を設定します。"
  ],
  "timbre.flangerDepthParamHelp": [
    "フランジャーの深さ · 0〜10 ms",
    "掃引の深さを指定します。実際の深さの上限は遅延時間から0.25 msを引いた値です。"
  ],
  "timbre.flangerRateParamHelp": [
    "フランジャーの速さ · 0.02〜5 Hz",
    "1秒あたりの変調サイクル数を設定します。"
  ],
  "timbre.flangerFeedbackParamHelp": [
    "フランジャーのフィードバック · 0〜0.85",
    "遅延音を戻して、掃引の共鳴を強めます。"
  ],
  "timbre.flangerMixParamHelp": [
    "フランジャーのミックス · 0〜100%",
    "原音と遅延音のバランスを調整します。0%は原音、100%は処理音です。"
  ],
  "timbre.chorusDelayParamHelp": [
    "コーラスの遅延 · 10〜35 ms",
    "コーラスの各ボイスの基準遅延時間を設定します。"
  ],
  "timbre.chorusDepthParamHelp": [
    "コーラスの深さ · 0〜20 ms",
    "掃引の深さを指定します。実際の深さの上限は遅延時間から5 msを引いた値です。"
  ],
  "timbre.chorusRateParamHelp": [
    "コーラスの速さ · 0.02〜3 Hz",
    "コーラス変調の速さを1秒あたりのサイクル数で設定します。"
  ],
  "timbre.chorusMixParamHelp": [
    "コーラスのミックス · 0〜100%",
    "原音とコーラス音のバランスを調整します。0%は原音、100%は処理音です。"
  ],
  "timbre.delayTimeParamHelp": [
    "ディレイ時間 · 100 ms〜1.5 s",
    "エコーの間隔を設定します。"
  ],
  "timbre.delayFeedbackParamHelp": [
    "ディレイのフィードバック · 0〜0.85",
    "繰り返すために遅延回路へ戻す音の量を設定します。"
  ],
  "timbre.delayMixParamHelp": [
    "ディレイのミックス · 0〜100%",
    "原音とエコーのバランスを調整します。0%は原音、100%は処理音です。"
  ],
  "space.resetButton": "すべてのカーブを既定値に戻し、方向をオン、距離とリバーブをオフ、減衰時間を 1.2 s に設定します。",
  "space.reverbDecay": "リバーブの減衰時間を 0.3〜4 s に設定します。",
  "space.directionModeHelp": [
    "方向 · −1800°〜+1800°",
    "リスナーの周囲で音を移動します。正は時計回り、負は反時計回りです。360°で1周します。"
  ],
  "space.distanceModeHelp": [
    "距離 · 0〜1",
    "近い (0) から遠い (1) へ、音量・フィルター・空間の印象を変えます。メートルで校正された距離ではありません。"
  ],
  "space.reverbModeHelp": [
    "リバーブ量 · 0〜100%",
    "リバーブへ送る音の量をカーブで設定します。減衰時間は0.3〜4 sで別途設定します。残響はファイルの末尾で終わります。"
  ],
  "granular.resetButton": "すべてのカーブを既定値に戻し、ソース範囲を先頭の最小長に戻します。",
  "granular.positionModeHelp": [
    "読み取り位置 · ソース範囲の0〜100%",
    "選択したソース範囲内で、グレインの開始位置を指定します。出力の再生位置は変わりません。"
  ],
  "granular.spreadModeHelp": [
    "分散 · 0〜100%",
    "選択範囲内で、読み取り位置の周辺にグレインの読み取り位置をランダムに分散させます。"
  ],
  "granular.sizeModeHelp": [
    "グレイン長 · 5〜1000 ms",
    "グレインの長さを指定します。現在のピッチでソース範囲に収まるよう、実際には短くなることがあります。"
  ],
  "granular.densityModeHelp": [
    "密度 · 1〜80 グレイン/秒",
    "1秒あたりに生成するグレイン数を設定します。試聴時は同時に最大64、高密度・長い設定では32に制限し、短くフェードアウトします。書き出しでは予定されたすべてのグレインを処理します。"
  ],
  "granular.pitchLowModeHelp": [
    "ピッチ下限 · −24〜+24 半音",
    "グレインのランダムなピッチ範囲の一端を設定します。下限が上限を超えると、上下限を入れ替えます。"
  ],
  "granular.pitchHighModeHelp": [
    "ピッチ上限 · −24〜+24 半音",
    "ランダムなピッチ範囲のもう一端を設定します。12半音で1オクターブです。ピッチはグレインの読み取り速度にも影響します。"
  ],
  "spectral.resetButton": "すべてのスペクトルカーブを既定値に戻します。",
  "spectral.shiftModeHelp": [
    "スペクトルシフト · −2000〜+2000 Hz",
    "スペクトルの周波数を一定の Hz 値だけずらします。0 Hzでは元の位置を保ちます。"
  ],
  "spectral.stretchModeHelp": [
    "スペクトル伸縮 · 0.5〜2",
    "1 kHzを中心に周波数間隔を圧縮または拡張します。1は変化なしです。再生速度とファイルの長さは変わりません。"
  ],
  "spectral.blurModeHelp": [
    "スペクトルぼかし · 0〜100%",
    "時間方向のスペクトル変化をなめらかにします。0%は変化なしです。周波数の位置とファイルの長さは変わりません。"
  ],
  "spectral.harmonicityModeHelp": [
    "調波性 · −100%〜+100%",
    "ピーク間の関係を変えます。負の値は調波的に、正の値は非調波的にします。0%は変化なしです。"
  ],
  "spectral.freezeModeHelp": [
    "スペクトルフリーズ · 0〜100%",
    "取得したスペクトル状態を保持します。0%でオフ、100%で完全に保持します。ファイルの長さは変わりません。"
  ],
  "oscillator.resetButton": "現在の合成モードのすべてのカーブを既定値に戻します。",
  "oscillator.resynthesisMode": "作業用音声を解析し、部分音を使ってスペクトルを再構成します。",
  "oscillator.convolutionButton": "オシレーターで音を作ります。必要に応じて、ファイルをインパルス応答として使い、音色を変えられます。",
  "oscillator.sine": "オシレーターにサイン波を使います。",
  "oscillator.triangle": "オシレーターに三角波を使います。",
  "oscillator.saw": "オシレーターにノコギリ波を使います。",
  "oscillator.square": "オシレーターに矩形波を使います。",
  "oscillator.countSelect": "設定するオシレーターの数を選びます。",
  "oscillator.stackSelect": "基準周波数に対するオシレーター周波数の配置を選びます。",
  "oscillator.modulationSelect": "FM、AM、リング変調、またはオフを選びます。",
  "oscillator.modulationRatioInput": "各オシレーター周波数に対する変調器の周波数比を設定します。",
  "oscillator.partialCountSelect": "再合成に使用する部分音の上限を 16・32・64・128 から選びます。",
  "oscillator.convolutionWet": "オシレーターの原音とインパルス応答で処理した音を混ぜます。",
  "oscillator.impulseLength": "使用するインパルス応答の長さを設定します。3秒未満のファイルは全体を使います。",
  "oscillator.basePitchModeHelp": [
    "基準周波数 · 20〜4000 Hz",
    "オシレーター群の基準周波数を設定します。ファイル再合成では、解析した部分音を移調します。"
  ],
  "oscillator.deviationModeHelp": [
    "ずれ · 音源と配置に依存",
    "ユニゾンでは各ボイスを最大±50セントずらします。他の配置とファイル再合成では、部分音の関係を0〜0.38の量で変化させます。0では元の配置を保ちます。"
  ],
  "oscillator.slopeModeHelp": [
    "スペクトル傾斜 · −24〜+12 dB/oct",
    "基準周波数に対するボイスや部分音のレベル傾斜を設定します。負の値は低域を、正の値は高域を強調します。"
  ],
  "oscillator.modulationCurveModeHelp": [
    "変調の強さ · FM / AM / リング",
    "FMの指数は0〜4です。AMの深さとリング変調のミックスは0〜100%です。カーブは選択中の変調モードに従います。"
  ],
  "state.active": "有効",
  "state.bypassed": "バイパス中",
  "state.on": "オン · クリックでオフ",
  "state.off": "オフ · クリックで有効化して編集",
  "hub.info": "ショートカットと対応ファイルを表示します。",
  "hub.inspector": "インスペクタの表示を切り替えます · I",
  "hub.openAudio": "作業用音声としてファイルを開きます。",
  "hub.export": "再生と同じ音声を 24 ビット WAV でダウンロードします。",
  "hub.original": "元の音声に戻します。",
  "hub.grainSource": "モノミックスは左右を 50% ずつ使います。左または右を選ぶと元音声の一方のチャンネルだけを使います。",
  "hub.openIR": "インパルス応答として使う別のファイルを開きます。",
  "hub.processFromHere": "現在の結果を新しい入力として、同じ Lab で新たな処理を始めます。未保存の変更は先に保存され、これまでのステージは保持されます。",
  "hub.rewind": "再生位置を先頭に戻します。",
  "hub.play": "スペースキーでステレオプレビューを再生または一時停止します。",
  "hub.stop": "再生を停止して先頭に戻ります。",
  "hub.loop": "プレビュー全体を先頭から繰り返し再生します。",
  "hub.resultMode": "出力波形とソノグラムを切り替えます。ソノグラムは一定の間隔で、周波数帯域ごとに最も強いチャンネルのレベルを表示します。音は変わりません。",
  "hub.gain": "再生、WAV、次の Lab に渡す出力のゲインを調整します。処理済み出力の上限は −1 dBFS です。",
  "hub.clip": "出力のクリップを表示します。クリックでリセットします。",
  "hub.fadeIn": "ドラッグしてフェードインの長さを調整します。",
  "hub.fadeOut": "ドラッグしてフェードアウトの長さを調整します。",
  "granular.durationInput": "出力の長さを 0〜10 分に設定します。",
  "oscillator.durationInput": "合成時間を 0〜10 分に設定します。インパルス応答の残響で出力が長くなることがあります。",
  "state.spectralOn": "オン · 選択中のエフェクトをもう一度クリックするとオフ",
  "hub.exportStage": "保存済みの段階「{stage}」をWAVで書き出します。未確定の編集は含まれません。",
  "hub.selectedStage": "選択中の保存済み段階：{stage} · Deleteキーで削除",
  "hub.savedStage": "保存済み段階：{stage} · 前の段階：{parent}",
  "hub.source": "ソース",
  "chain.timbre": "ドラッグして並べ替えます。キーボード：Alt + ← / →",
  "chain.spectral": "{effect} をクリックして編集し、ドラッグして処理順を変更します。キーボード：Alt + ← / →",
  "oscillator.sourceBand": "合成方式を選びます。ファイルのインパルス応答はオシレーター音に適用されます。"
};
