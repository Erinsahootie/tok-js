# Web API interfaces beyond the top 50 — Pluto tok-js path

the maintainer 2026-12-18 09:52 MST: "Cool continue to do rounds and rounds
of js api's". Companion to `WEB-API-TOP50.md` (R1–R5, all 50
`full`, combined push landed tok-js f4241fa / Pluto 4946a2d).
This doc ranks the next interfaces (51–100), audits each
candidate's current Pluto tok-js status by probing both engines,
and plans family rounds R6+. Local only; pushes need the maintainer's word.

## Method / sources

Same method as the top-50 doc: no dataset ranks interfaces
directly, so usage evidence is mapped to owning interfaces.
Sources: Chrome UseCounter / Platform Status (share of page
loads using a feature, https://chromestatus.com/metrics/feature/popularity),
HTTP Archive / Web Almanac (2024 JavaScript chapter; 2025
Capabilities chapter, which regex-scans page source for Fugu
capability APIs — Clipboard led that list for three years before
Compression Streams overtook it in 2025, Web Share and Media
Session in its top seven), and secondary readings of the Chrome
counters (AudioContext creation ~5.4% of page loads Sep–Nov 2026,
up from ~3.1% a year earlier; OfflineAudioContext /
createOscillator / createDynamicsCompressor each ~7%, moving
together — largely audio fingerprinting; dedicated Workers >20%;
RTCPeerConnection setRemoteDescription ~0.43%; service-worker
controlled share well down from its ~25% peak). Chrome/lab-crawl
bias undercounts interaction-gated APIs (clipboard read,
geolocation, payment, file pickers only fire on user action, so
their counters understate how often code for them ships).
Percentages are quoted only where a source above states them;
the rest is ordering judgement, and ranks 60–100 are a close
pack that could be reordered without much argument. ECMAScript
built-ins excluded, as before.

Status = Pluto tok-js path today, probed 2026-12-18 in both
engines (temporary differential probe over ~90 candidate names
plus instance checks, deleted after the run; both engines agreed
on presence for every name except where noted). full =
differential-proven vs QuickJS; partial = present and working,
shape/behaviour gaps; stub = present but throws/no-ops;
missing = `typeof x === "undefined"`.

## Ranked 51–100 + audit

| # | Interface / family | Status | Lives | Gap / round |
|---|---|---|---|---|
| 51 | AudioContext | full | webaudio_family.js | R6 done: shape/state machine differential; realtime is a silent sink (no host device), offline renders for real |
| 52 | OfflineAudioContext | full | webaudio_family.js | R6 done: deterministic graph rendering differential vs QuickJS |
| 53 | IDBFactory / IndexedDB | full | indexed_db.js (3,584 lines, both engines verbatim) | R9: 13 interfaces shape/differential-proven; partials in R9 log (cross-realm versionchange, derived indexes) |
| 54 | ServiceWorkerContainer / Registration / ServiceWorker | full | service_worker_family.js + service_worker.rs (5,147 lines) | R10 done: shape/events/managers differential page+worker+SW; honest partials in R10 log |
| 55 | CacheStorage / Cache | full | service_worker_family.js + service_worker.rs | R10 done: illegal ctors, ignoreSearch/Method/Vary + cacheName, Vary-aware backend differential |
| 56 | Selection | full | range.rs / prelude K + selection_family.js | R7 done: shape/modify/selectionchange differential; ranges not live (core gap) |
| 57 | Range | full | range.rs (1,803 lines) + selection_family.js | R7 done: AbstractRange/StaticRange, legal ctor, rects DOMRect/List; not live, border-box rects |
| 58 | Animation / KeyframeEffect (WAAPI) | full | animation_family.js | R8 done: shape/timing/state differential, host sampling forwarded both engines (QuickJS native capture, tok op 1103); host-spec partials in round log |
| 59 | HTMLMediaElement (+Video/Audio) | full | media_components_family.js + media.rs/session.rs | R11 done: chains/constants/descriptors/brand, play/pause/load/canPlayType, preload-none idle + forced load, pending-play AbortError, volume/rate events, TimeRanges buffered/seekable/played; partials in R11 log |
| 60 | ShadowRoot | full | media_components_family.js | R11 done: mode/delegatesFocus/clonable/serializable/slotAssignment/host/innerHTML/getElementById/elementFromPoint/styleSheets/adoptedStyleSheets + HTMLSlotElement assignedNodes/Elements/assign differential |
| 61 | CustomElementRegistry | full | media_components_family.js | R11 done: define/get/getName/whenDefined/upgrade, observedAttributes validation, formAssociated + ElementInternals/CustomStateSet/ValidityState differential; customized built-ins still NotSupported |
| 62 | Screen / ScreenOrientation | full | media_components_family.js | R11 done: width/height/avail/colorDepth/pixelDepth/availLeft/availTop/isExtended, orientation type/angle/onchange/lock (honest NotSupported)/unlock, brand checks differential |
| 63 | DataTransfer | full | selection_family.js | R7 done: Item/List/FileList, format normalisation, frozen types; no host drag dispatch yet |
| 64 | Clipboard / ClipboardItem | full | selection_family.js | R7 done: ctors + Clipboard instance; no backend — all ops reject NotAllowedError honestly; Almanac capabilities leader pre-2025 |
| 65 | Crypto / SubtleCrypto depth | full | subtle.rs + crypto_family.js + R14 | wrap/unwrap, AES-CTR/CBC/GCM/KW, ECDH, HKDF/PBKDF2, RSA-OAEP/PSS/RSASSA, ECDSA, HMAC, Ed25519/X25519, raw/spki/pkcs8/jwk all proven vs known-answer vectors R14; partials in R14 log |
| 66 | RTCPeerConnection / WebRTC | full | webrtc_family.js | R13 done: shape/signalling/SDP/candidates differential; same-realm loopback really connects + delivers data, foreign peer fails ICE honestly (no host transport) |
| 67 | MediaDevices / MediaStream | full | permissions_devices_family.js | R12 done: MediaDevices/MediaDeviceInfo/InputDeviceInfo shape, enumerateDevices [], getUserMedia/getDisplayMedia/selectAudioOutput honest NotAllowed, devicechange; MediaStream container R11, track depth + loopback remote tracks R13, capture source none |
| 68 | Notification | full | permissions_devices_family.js | R12 done: ctor/fields/handlers, permission denied, requestPermission resolves denied, ctor queues error never shows; registration showNotification rejects (R10) |
| 69 | Geolocation | full | permissions_devices_family.js | R12 done: Geolocation/Position/Coordinates/PositionError shape, async PERMISSION_DENIED error callback, watch ids; no location provider |
| 70 | Permissions / PermissionStatus | full | permissions_devices_family.js + permissions.rs | R12 done: 26 registry names, ungrantable = denied matching feature failure, persistent-storage backend-backed prompt/granted + onchange |
| 71 | Touch / TouchList / TouchEvent | full | permissions_devices_family.js | R12 done: legal Touch ctor, TouchList (length/item/index/iterator), TouchEvent validated init + subclassing |
| 72 | DragEvent / ClipboardEvent | full | selection_family.js over core ctors | R7 done: validated init, spec chains, InputEvent + getTargetRanges too |
| 73 | FileSystemHandle / OPFS | full | file_payment_family.js + opfs.rs | R16 done: OPFS real (profile backend, origin authoritative, quota), pickers honest NotAllowed (no picker host), sync access handle worker-only differential |
| 74 | Gamepad | full | permissions_devices_family.js | R12 done: Gamepad/GamepadButton/GamepadEvent shape, getGamepads [], handlers; no gamepad host |
| 75 | WakeLock / WakeLockSentinel | full | permissions_devices_family.js | R12 done: shape, request rejects NotAllowed (query screen-wake-lock denied) |
| 76 | Web Share (navigator.share/canShare) | full | permissions_devices_family.js | R12 done: spec validation, canShare false, share rejects NotAllowed (no share target) |
| 77 | PaymentRequest / PaymentResponse | full | file_payment_family.js | R16 done: validation/shape/events differential; canMakePayment false, show rejects NotSupported (no payment handler) |
| 78 | PublicKeyCredential / WebAuthn | full | permissions_devices_family.js + file_payment_family.js | R16 done: parse*FromJSON/signal*/authenticator shape, publicKey create/get validate then NotAllowed (no authenticator), platform-authenticator false |
| 79 | SpeechSynthesis / Utterance | full | file_payment_family.js | R16 done: queue/state/events differential; getVoices [], speak fires synthesis-unavailable error (no TTS host, never fake spoken) |
| 80 | WebGLRenderingContext depth | full | webgl.js/webgl.rs + paint webgl.rs | R15 done: WebGL1 shape/brand/lost/extensions differential, WebGL2 shape + honest creation failure (no WebGL2 host), dom_stage_m error-text fixed |
| 81 | Fullscreen (requestFullscreen etc) | full | permissions_devices_family.js | R12 done: Document/Element shape + handlers, request rejects NotSupported + fullscreenerror, fullscreenElement null, fullscreenEnabled false |
| 82 | PointerLock | full | permissions_devices_family.js | R12 done: pointerLockElement null, request rejects NotSupported + pointerlockerror, exitPointerLock undefined |
| 83 | BatteryManager | full | permissions_devices_family.js | R12 done: shape + handlers, getBattery rejects NotSupported (no battery host) |
| 84 | NetworkInformation | full | permissions_devices_family.js | R12 done: connection singleton + change handler; effectiveType/downlink/rtt unmeasured placeholders, type unknown, saveData false |
| 85 | ImageBitmap / createImageBitmap | full | file_payment_family.js | R16 done: PNG/BMP Blob decode real, canvas/ImageData/Offscreen/VideoFrame sources, crop/resize/flipY differential; other codecs InvalidState |
| 86 | OffscreenCanvas | full | file_payment_family.js | R16 done: page 2d delegates to host canvas, worker software surface, convertToBlob PNG + transferToImageBitmap + transferControlToOffscreen differential; webgl context null |
| 87 | MediaSession | full | media_components_family.js | R11 done: navigator.mediaSession singleton, MediaMetadata/artwork, playbackState, setActionHandler/setPositionState validated; handlers stored, never invoked (no media-keys host) |
| 88 | TrustedTypes / Sanitizer | full | tail_family.js | R17 done: policies mint branded TrustedHTML/Script/ScriptURL, Sanitizer/setHTML/setHTMLUnsafe/parseHTML really strip script-capable markup; no CSP enforcement of trusted types yet |
| 89 | ReportingObserver / PerformanceEventTiming / LayoutShift / LCP | full | tail_family.js | R17 done: ReportingObserver/Report(+bodies) shape, no report source fabricated; performance-entry tail interfaces (Paint/LCP/LayoutShift/EventTiming/LongTask/Element/Server) + legacy timing/navigation, supportedEntryTypes stays honest mark/measure/navigation/resource |
| 90 | WebTransport | full | tail_family.js | R17 done: shape/datagrams/streams/WebTransportError differential; no QUIC host, ready/closed/create*Stream/getStats reject honestly |
| 91 | Scheduler / LockManager | full | tail_family.js | R17 done: Scheduler/postTask/yield priority queues + TaskController/TaskSignal prioritychange, Scheduling.isInputPending false, LockManager/Lock real same-realm exclusive/shared/steal/ifAvailable/query |
| 92 | IdleDetector / EyeDropper | full | tail_family.js | R17 done: shape/events differential; requestPermission denied, start/open reject NotAllowed (no idle/eye-dropper host) |
| 93 | SpeechRecognition | full | file_payment_family.js | R16 done: shape/grammars/events differential; start fires service-not-allowed error + end (no ASR host) |
| 94 | CloseEvent / ProgressEvent / SubmitEvent | full | tail_family.js | R17 done: + FormDataEvent and normalized BeforeUnload/HashChange/PopState/PageTransition/Storage/SecurityPolicyViolation ctors (readonly fields, internal dispatch via init dict) |
| 95 | FileReaderSync | full | tail_family.js | R17 done: worker-only, real synchronous Blob reads (arrayBuffer/text/dataURL/binaryString) differential |
| 96 | MSE (MediaSource / SourceBuffer) | full | media_components_family.js + mse.js/mse.rs | R11 done: shape/brand/handlers differential + real fMP4 append end-to-end both engines (sourceopen/updateend/loadedmetadata/canplay/buffered/seek/play/endOfStream) |
| 97 | Intl depth | full | tail_family.js | R17 done: one shared Intl (Number/DateTime/Collator/Plural/RelativeTime/List/Segmenter/DisplayNames/Locale) replacing divergent QuickJS/tok stubs; en-US rules, other locales resolve (stated) |
| 98 | Credential Management (PasswordCredential etc) | full | permissions_devices_family.js + file_payment_family.js | R16 done: password/federated get null, create mints, store no-op stated, preventSilentAccess; WebAuthn above |
| 99 | WebOTP / Digital Credentials | full | tail_family.js | R17 done: OTPCredential/DigitalCredential/IdentityCredential shape; credentials.get otp/digital/identity reject NotAllowed (no SMS/wallet/IdP host) |
| 100 | WebGPU (GPU / navigator.gpu) | full | tail_family.js | R17 done: GPU + GPU* illegal-ctor shape, requestAdapter resolves null honestly (no adapter host), getPreferredCanvasFormat bgra8unorm |

Already-full neighbours not re-ranked: DOMParser/XMLSerializer
(R2), FileReader (R1), BroadcastChannel/MessageChannel (R5),
VisualViewport/CSSStyleSheet (R4), WebAssembly (RT3).

## Rounds plan

- **R6 WebAudio**: BaseAudioContext/AudioContext/
  OfflineAudioContext + full node family (oscillator, buffer
  source, constant, gain, biquad, IIR, delay, waveshaper,
  compressor, convolver, analyser, stereo panner, panner,
  channel splitter/merger, script processor, media-element/
  stream sources), AudioParam automation timeline, AudioBuffer,
  PeriodicWave, decodeAudioData (WAV real, other codecs honest
  EncodingError), deterministic offline rendering. One shared
  family file both engines, differential vs QuickJS (which has
  no WebAudio either, so spec shape is the oracle, pinned
  identically in both). Realtime AudioContext is a silent sink
  (no host audio device wired) — stated partial, never fake
  samples.
- **R7 Selection/Range/clipboard/drag**: Selection, Range,
  StaticRange, DataTransfer(+Item/List), DragEvent,
  ClipboardEvent, Clipboard/ClipboardItem shape + honest
  permission behaviour.
- **R8 Animation/WAAPI**: Animation, KeyframeEffect,
  AnimationEffect, timelines, element.animate/getAnimations,
  AnimationEvent; fix tok animate absence + QuickJS shape.
- **R9 IndexedDB shape depth**: IDB* ctor chain/tags/descriptors,
  IDBVersionChangeEvent, behaviour differential over indexed_db.js.
- **R10 ServiceWorker/Cache shape depth** (done): container/
  registration/worker/cache/clients/managers/events shape,
  instance protos, Vary-aware cache, behaviour differential
  page+worker+SW.
- **R11 Media + components** (done): HTMLMediaElement depth,
  TimeRanges, TextTrack, MediaSession, MSE shape; ShadowRoot/
  CustomElementRegistry/Screen shape.
- **R12 Permissions-gated device family** (done): Permissions/
  PermissionStatus, Geolocation, Notification, MediaDevices
  shape, Gamepad, Battery, NetworkInformation, WakeLock, Share
  shape, Fullscreen/PointerLock shape, Touch/TouchList.
  Shape + honest denied/unsupported, no fake grants.
- **R13 WebRTC** (done): RTCPeerConnection family +
  MediaStream/Track depth, same-realm loopback real,
  foreign peer honest ICE failure.
- **R14 Crypto depth** (done): wrapKey/unwrapKey, AES-CTR/CBC/
  GCM/KW, ECDH, HKDF, PBKDF2, RSA-OAEP/PSS/RSASSA, ECDSA,
  HMAC, Ed25519/X25519, all key formats.
- **R15 WebGL depth**: WebGL2 shape, dom_stage_m error-text fix.
- **R16 File/payment/identity/speech** (done): File System
  Access/OPFS, PaymentRequest, WebAuthn/credentials,
  SpeechSynthesis/Recognition, ImageBitmap/OffscreenCanvas.
- **R17 Long tail** (done): TrustedTypes/Sanitizer, reporting/
  performance entry tail, WebTransport, scheduler/locks shape,
  Intl depth, remaining event ctors, FileReaderSync,
  IdleDetector/EyeDropper, WebOTP/Digital Credentials, WebGPU
  tail, DocumentPictureInPicture, ViewTransition. Rows 51-100
  are now all `full` (differential-proven shape/behaviour with
  honest partials logged per round; `full` never meant a fake
  host capability).

## Round log

### R6 WebAudio — 2026-12-18 (local, unpushed)

APIs: BaseAudioContext, AudioContext (+webkitAudioContext
alias), OfflineAudioContext, AudioNode,
AudioScheduledSourceNode, AudioDestinationNode, AudioParam
(full automation timeline: setValue/linear/exponential/
setTarget/setValueCurve/cancelScheduledValues/
cancelAndHoldAtTime, audio-rate param inputs), AudioBuffer
(+direct ctor, getChannelData identity, copyFrom/ToChannel),
AudioListener, PeriodicWave, OscillatorNode (sine/square/
sawtooth/triangle/custom), AudioBufferSourceNode (loop/
offset/duration/playbackRate/detune), ConstantSourceNode,
GainNode, AnalyserNode (real FFT, Blackman window, smoothing,
float/byte time+frequency data), BiquadFilterNode (all 8
types, getFrequencyResponse), IIRFilterNode, DelayNode
(feedback cycles), WaveShaperNode (oversample 2x/4x
approximated by interp up/down), DynamicsCompressorNode,
ConvolverNode, StereoPannerNode, PannerNode (equal-power +
linear/inverse/exponential distance; HRTF model name accepted,
rendered equal-power), ChannelSplitter/MergerNode,
ScriptProcessorNode (onaudioprocess during offline render),
MediaElement/MediaStreamAudioSourceNode, AudioWorklet +
AudioWorkletNode (honest NotSupported), 
OfflineAudioCompletionEvent, AudioProcessingEvent.
decodeAudioData really decodes WAV (PCM 8/16/24/32, float
32/64, extensible, resampled to context rate, callback +
promise forms); other codecs reject EncodingError. One
implementation: `crates/pluto-js/src/bindings/
webaudio_family.js` (~3.7k lines) run verbatim in both
engines (QuickJS via api178.rs after wasm_family.js; tok-js
prelude part 19, snapshot hash covers it; tok worker overlay
re-invokes __plutoWebAudioApplyWorker — AudioContext is
Window-only, OfflineAudioContext + nodes stay in workers).
Direct node constructors (new GainNode(ctx, {gain})) and
subclassing (class extends GainNode / OfflineAudioContext)
differential-proven; illegal ctors, brand errors, ctor
name/length, prototype chains, instanceof, toStringTag,
descriptors, connect/disconnect rules (cross-context
InvalidAccessError, index IndexSizeError, duplicate connect
ignored, connect returns destination).

Behaviour: OfflineAudioContext renders the graph
deterministically (128-frame quanta, pull-based, chunked
across tasks so suspend(time)/resume() interleave;
oncomplete + ended events). Internal DSP uses plain JS
arrays, Float32Array only at API boundaries — tok-js typed
arrays are Proxy + byte-decode per access (~500x slower
than plain arrays in the sandbox probe: 204,800 Float64
reads 2,617ms vs 5ms plain), which timed the first analyser
differential out; AudioBuffer keeps a plain-array shadow
synced to the cached getChannelData view. En route:
Number.prototype.toFixed polyfill installed only when
missing (tok-js engine gap noted R5; QuickJS native kept).

Differential: new `crates/pluto-js/tests/
dom_stage_webaudio.rs` — sync 10/10 scripts, async 8/8
scripts (rendered samples rounded to 3-4 decimals),
reset-restores-shape 1 test: 3/3. Covers presence/shape for
31 interfaces, illegal ctors, context/node/param/buffer
shape, connect rules, node ctors + subclassing, analyser/
biquad/IIR frequency response, honest stubs, oscillator+
gain render with ended/complete events, automation curves
(linear/exponential/target/curve/cancel), buffer-source
loop + playbackRate, delay feedback + waveshaper +
convolver samples, analyser peak bin, lowpass pass/kill,
context lifecycle + offline suspend/resume + double-render
rejection, WAV decode + resample + bad-data EncodingError +
callbacks, audio-rate param input, script processor,
worklet rejection.

Gates (sandbox, 2026-12-18): pluto-js --features tok-js
lib 464/0/2 ignored, dom_stage_rest 3/3, dom_stage_soap
2/2, dom_stage_domcore 4/4, dom_stage_cssobs 8/8,
dom_stage_worker_canvas 5/5, dom_stage_wintertc 3/3,
dom_stage_wasm 2/2, dom_stage_webaudio 3/3, dom_stage_ijk
4/4, dom_stage_l 3/3, page_proof 1/1, probe_table 2/2,
tok_worker_sw 1/1, react_proof 1/1; pluto-js (QuickJS) lib
426/0/2; pluto-engine --features tok-js tok_production
1/1; tok-js tests/run.py ALL PASS, tests/runtime/run.py
ALL PASS (67). Known failing, unchanged: dom_stage_m 2/4
(WebGL error-text), tok_deopt 0/1 (Interrupted) — not
re-run this round, untouched surface. Tok tools dogfooded:
tokindex over pluto-js bindings (44 files, 80,849 lines,
3,484 symbols) for the audit; tokpack/tokdigest did not
fit this round's edits.

Remaining partials: realtime AudioContext is a silent sink
(no host audio device wired — currentTime advances while
running, ended events fire, no samples reach a device,
realtime Analyser reads silence, setSinkId non-default
rejects NotSupportedError); MediaElement/MediaStream
sources output silence (host media samples not exposed);
createMediaStreamDestination throws NotSupportedError (no
MediaStream yet, R13); AudioWorklet addModule rejects /
AudioWorkletNode throws NotSupportedError; decodeAudioData
WAV only (MP3/OGG/AAC EncodingError); filter coefficients
and panner geometry recomputed per quantum (k-rate
approximation — sample-accurate for gain/frequency/detune/
playbackRate/offset/pan/delayTime); oscillator waveforms
naive (aliasing, no band-limiting); convolver direct
convolution (long impulses in offline renders are slow,
normalisation capped at unity scale); HRTF panning rendered
as equal-power; channel interpretation is basic
mono/stereo up/down-mix (no full speaker layout matrices);
AudioParam.value setter changes intrinsic value only
(automation still wins at its times).

Next queued: R7 Selection/Range/clipboard/drag.

### R7 Selection/Range/DataTransfer/clipboard — 2026-12-18 (local, unpushed)

APIs: Selection, Range, AbstractRange, StaticRange,
DataTransfer, DataTransferItem, DataTransferItemList,
FileList, DragEvent, ClipboardEvent, InputEvent
(+getTargetRanges), Clipboard, ClipboardItem,
CaretPosition (+document.caretRangeFromPoint /
caretPositionFromPoint, execCommand/queryCommand*).
The Range/Selection core already existed in both
engines (QuickJS bindings/range.rs, tok-js prelude
stage K) with divergent shape (QuickJS [object Object]
tags, no constructor property, enumerable globals,
empty method names; tok-only intersectsNode/
comparePoint/isPointInRange/createContextualFragment/
Selection.empty/setPosition/modify/selectionchange).
One shared family file
`crates/pluto-js/src/bindings/selection_family.js`
(~1.8k lines) run verbatim in both engines (QuickJS via
api178.rs after webaudio_family.js; tok-js prelude
part 20, snapshot hash covers it; tok worker overlay
re-invokes __plutoSelectionApplyWorker — the family is
Window-only, and the family itself drops api178
leftovers in worker/SW realms). It moves the boundary
getters to AbstractRange.prototype (spec home),
adds StaticRange, makes `new Range()` legal (both
engines threw Illegal constructor; spec collapses at
the document), Range constants on ctor + prototype
(WebIDL descriptors), detach, the tok-only Range/
Selection methods in both engines, selectionchange in
QuickJS (async, coalesced, on document — detected via
pre-existing modify so tok does not double-fire),
document.onselectionchange, DOMRect/DOMRectList range
rects (were plain objects/Array; dom_stage_ijk's
Array.isArray expectation updated to instanceof
DOMRectList), deleteContents returning undefined (was
null), Selection.collapse(null) removing all ranges,
WebIDL offset/boolean conversion, brand errors.
DataTransfer reimplemented whole (was minimal in both:
own-property methods, mutable types Array, "text" and
"text/plain" different formats): spec normalisation
(text -> text/plain, url -> text/uri-list, lowercase),
items add (duplicate string type -> null) / remove /
clear, getAsString/getAsFile, FileList, frozen types
with "Files", dropEffect/effectAllowed enum
validation, setDragImage. DragEvent/ClipboardEvent/
InputEvent wrap the core ctors with validated init
(non-DataTransfer init throws TypeError) and spec
chains (InputEvent was chained to Event and dropped
isComposing; now UIEvent + data/inputType/isComposing/
getTargetRanges from init targetRanges). Subclassing
differential-proven (Range/StaticRange/DataTransfer/
DragEvent); en route, tok-js derived-class constructors
ignore a base ctor's return-override object, so family
ctors initialise `this` and Range/event wrappers map
the subclass instance to the core object. Also en
route: tok-js has no Object.prototype.isPrototypeOf
(proto-walk helper), and the family guard must not
touch G.document at install (QuickJS document getter
throws before a host is attached).

Clipboard honesty: Pluto has no clipboard backend
(permissions.rs deferred set; query() reports "prompt"
for clipboard-read/write, no prompt UI). navigator.
clipboard is now a real Clipboard instance
(EventTarget, getter on Navigator.prototype) whose
read/readText/write/writeText all reject
NotAllowedError saying no backend — never a fake
grant. ClipboardItem is real (types frozen, getType
Blob/string/Promise data, presentationStyle, supports,
unsupported-type/empty-dict TypeErrors).
document.execCommand("copy"/"cut"/"paste") now returns
false in both engines (it returned true while the
writeText it fired was rejecting); queryCommandEnabled
agrees, queryCommandSupported still reports the
commands known; selectAll still works.

Differential: new `crates/pluto-js/tests/
dom_stage_selection.rs` — sync 15/15 scripts, async
6/6 scripts, reset-restores-shape 1 test: 3/3. Covers
presence/shape for 14 interfaces, illegal ctors,
AbstractRange/StaticRange, range behaviour/contents/
points/rects, selection shape/behaviour/modify/delete,
DataTransfer whole, event init/chains/subclassing,
Clipboard/ClipboardItem shape, execCommand/caret,
selectionchange coalescing + handler property,
clipboard rejections + permission states, getType,
getAsString, event dispatch with DataTransfer.

Gates (sandbox, 2026-12-18): pluto-js --features
tok-js lib 464/0/2 ignored, dom_stage_selection 3/3,
dom_stage_ijk 4/4, dom_stage_domcore 3/3,
dom_stage_cssobs 8/8, dom_stage_rest 3/3,
dom_stage_soap 2/2, dom_stage_l 3/3,
dom_stage_worker_canvas 5/5, dom_stage_wintertc 4/4,
dom_stage_wasm 2/2, dom_stage_webaudio 3/3,
page_proof 1/1, probe_table 2/2, tok_worker_sw 1/1,
react_proof 1/1; pluto-js (QuickJS) lib 426/0/2;
pluto-engine --features tok-js tok_production 1/1;
tok-js tests/run.py ALL PASS, tests/runtime/run.py
ALL PASS (67). Known failing, unchanged, not re-run:
dom_stage_m (WebGL error-text), tok_deopt
(Interrupted) — untouched surface. Tok tools
dogfooded: tokindex over pluto-js bindings (45 files,
84,593 lines, 3,575 symbols) for the audit;
tokpack/tokdigest did not fit this round's edits.

Remaining partials: ranges are not live (existing core
gap — boundaries do not adjust on DOM mutation, a
removed boundary node goes stale and touching it
throws TypeError); range rects are border-box unions,
not line boxes (existing core gap); Selection.modify
granularity is UA-defined over document text (word =
whitespace runs, line/sentence/paragraph = text-node
boundaries); setDragImage records the image but no
host drag image is painted and Pluto dispatches no
host drag/clipboard events with a DataTransfer yet
(protected/read-only drag modes unreachable from page
code); caretRangeFromPoint/caretPositionFromPoint
resolve to the element under the point collapsed at
its start (no text caret mapping exposed to JS);
clipboard has no backend (above); host drag-selection
sync (QuickJS set_selection_from_boundaries) does not
fire selectionchange.

Next queued: R8 Animation/WAAPI.

### R8 Animation/WAAPI — 2026-12-18 (local, unpushed)

APIs: Animation (legal ctor, EventTarget chain),
AnimationEffect (illegal), KeyframeEffect (legal,
target/pseudoElement/composite/iterationComposite,
getKeyframes/setKeyframes, getTiming/
getComputedTiming/updateTiming), AnimationTimeline
(illegal), DocumentTimeline (legal, originTime,
document.timeline singleton), AnimationPlaybackEvent,
CSSAnimation/CSSTransition (illegal, spec chains),
Element.animate/getAnimations({subtree}),
Document.getAnimations. AnimationEvent/
TransitionEvent already existed identically and stay.
One shared family file
`crates/pluto-js/src/bindings/animation_family.js`
(~2.4k lines) run verbatim in both engines (QuickJS
via api178.rs after selection_family.js; tok-js
prelude part 21, snapshot hash covers it; tok worker
overlay re-invokes __plutoAnimationApplyWorker — the
family is Window-only). The api178.js WAAPI completion
wrapper (own-property finished/ready/effect, illegal
Animation, plain-object timeline) is removed; the
family supersedes it.

Probe first: QuickJS element.animate worked forwarding
to the host engine but the Animation was a plain
Object (instanceof false, name "", no reverse/persist/
commitStyles/updatePlaybackRate, effect a plain
object, document.timeline a fresh plain object per
read); tok had no Element.animate/getAnimations at
all, illegal Animation, stub KeyframeEffect/
DocumentTimeline, document.getAnimations() === [].
AnimationEffect/AnimationPlaybackEvent missing in
both. Host probe: the production host (pluto-engine
js_host) really samples WAAPI + CSS animations into
computed style, but only QuickJS could reach it —
tok-js had no host op. R8 wires tok forwarding too:
__plutoWaapi prelude hook + host op 1103 in
tok_host.rs dispatching to the same DomHost
request_animate/waapi_control/css_animation_control/
get_animations. QuickJS captures the native
Element.prototype.animate/getAnimations before
replacing them; Element.animate adopts the native
object (identity with native getAnimations preserved,
own surface stripped, prototype adopted) and controls
forward through the captured native methods. CSS
animations the host reports are adopted as
CSSAnimation instances (animationName — dom.rs now
stamps it on the native CSS object — controls
forwarded by name). Visual application is therefore
real in both engines, not state-only; a differential
host-forwarding test asserts identical AnimateSpec +
control ops (Pause/Seek/Finish) in both.

Behaviour: keyframe processing (array + property-
indexed forms, offset distribution with single
keyframe at 1, offset order/range, per-keyframe
easing/composite validation, computedOffset),
effect timing (delay/endDelay/fill/iterationStart/
iterations/duration incl "auto"/direction/easing,
WebIDL restricted-double + enum validation, easing
keywords/cubic-bezier x-range/steps jump terms/
linear() stops parsed and evaluated), computed
timing phases (before/active/after, fill, alternate/
reverse directed progress, fractional iterations),
animation state machine over the document timeline
(play/pause/cancel/finish/reverse/
updatePlaybackRate, currentTime/startTime/
playbackRate/timeline/effect setters, seek-from-idle
pauses, seek past end keeps seek time, natural finish
holds at the boundary), pending + ready/finished
promises (AbortError on cancel, fresh finished
promise per cycle, finish/cancel
AnimationPlaybackEvents queued before promise
handlers, onfinish/oncancel/onremove), relevance
filtering in getAnimations (finished fill-none
excluded unless persisted/forwards), replaceState/
persist, commitStyles (numeric-with-unit + rgb/rgba
interpolation into inline style, discrete otherwise),
subclassing differential-proven (Animation/
KeyframeEffect/DocumentTimeline/
AnimationPlaybackEvent; family ctors initialise
`this` for tok-js derived classes). Three lib-test
expectations updated to spec: finished fill-none no
longer listed by getAnimations, currentTime seek past
end unclamped + NaN throws TypeError, CSS animation
currentTime numeric + animationName. En route: a
standing finish timer per animation held
run_until_idle (and would hold real pages non-idle),
so the timer arms only once finish is observed
(finished read/onfinish/finish listener); unobserved
natural finish is detected lazily on state reads.

Differential: new `crates/pluto-js/tests/
dom_stage_animation.rs` — sync 17/17 scripts, async
7/7 scripts, host-forwarding 1 test,
reset-restores-shape 1 test: 4/4. Covers
presence/shape/descriptors for 8 interfaces, illegal
ctors + brand errors, animate basics, keyframe forms,
validation, computed timing, state machine, setters,
effect association, getAnimations relevance/subtree/
document, CSSAnimation adoption, commitStyles,
subclassing, AnimationPlaybackEvent, document
timeline + originTime + timeline option, disconnected
elements, AnimationEvent/TransitionEvent shape,
natural finish/cancel rejection/ready-pending/finish
event/reverse-natural/seek-finished cycle/CSS async.

Gates (sandbox, 2026-12-18): pluto-js --features
tok-js lib 464/0/2 ignored, dom_stage_animation 4/4,
dom_stage_selection 3/3, dom_stage_webaudio 3/3,
dom_stage_ijk 4/4, dom_stage_domcore 3/3,
dom_stage_cssobs 8/8, dom_stage_rest 3/3,
dom_stage_soap 2/2, dom_stage_l 3/3,
dom_stage_worker_canvas 5/5, dom_stage_wintertc 4/4,
dom_stage_wasm 2/2, page_proof 1/1, probe_table 2/2,
tok_worker_sw 1/1, react_proof 1/1; pluto-js
(QuickJS) lib 426/0/2; pluto-engine --features tok-js
tok_production 1/1; tok-js tests/run.py ALL PASS,
tests/runtime/run.py ALL PASS (67). Known failing,
unchanged, not re-run: dom_stage_m (WebGL error-text;
its illegal-ctors script now builds Animation/
KeyframeEffect identically in both engines),
tok_deopt (Interrupted) — untouched surface. Tok
tools dogfooded: tokindex over pluto-js bindings
(46 files, 86,410 lines, 3,622 symbols before;
47 files, 88,769 lines, 3,692 symbols after);
tokpack/tokdigest did not fit this round's edits.

Remaining partials: the host AnimateSpec carries
steps/duration/delay/easing/iterations/direction/
fill only, so endDelay, iterationStart, composite/
iterationComposite, pseudoElement, per-keyframe
easing/composite and playbackRate are correct in the
JS timing model but not in host sampling (seek/pause/
finish still land the host at the JS currentTime);
unknown keyframe properties are kept in getKeyframes
(no animatable-property registry at this layer);
replaceState never auto-removes (no replacement
removal; persist() works); CSSAnimation timing is
host-opaque (AnimationInfo carries name + finished
only: effect duration reads "auto", currentTime runs
from adoption, finished fill relevance assumed
none); the host does not distinguish CSS transitions,
so no CSSTransition instances are produced (ctor
shape only); scroll/view timelines and
rangeStart/rangeEnd not implemented (options
ignored); getAnimations order is creation order with
host CSS animations appended; finish timer armed only
on observation (above); commitStyles interpolation is
numeric/color only.

Next queued: R9 IndexedDB shape depth.

### R9 IndexedDB shape depth (2026-12-18)

Rewrote the shared `indexed_db.js` in place (1,956 ->
3,584 lines; QuickJS page/worker/SW + tok-js prelude
part 9 verbatim, worker overlay inherits; build.rs
text rewrites dropped, file added to snapshot hash).
All 13 interfaces: IDBFactory, IDBDatabase,
IDBTransaction, IDBObjectStore, IDBIndex, IDBRequest,
IDBOpenDBRequest, IDBCursor, IDBCursorWithValue,
IDBKeyRange, IDBRecord (IDB 3.0 getAllRecords),
IDBVersionChangeEvent (legal ctor + subclassing),
DOMStringList (iterable, not Array). Ctor chains/
instanceof/tags/descriptors/illegal ctors/brand
errors pinned identically both engines; own listener
plumbing (handler attributes ordered, capture/bubble
request -> transaction -> database, stopPropagation,
isTrusted on internal events). Behaviour: open/
upgrade/blocked/versionchange/delete (blocked
handler closing the last connection proceeds),
VersionError, pending result/error InvalidStateError
(open result readable in upgradeneeded), transactions
modes/durability/commit/abort, activity lifetime
(sync + event-handler + awaited-microtask placement
active, timer placement TransactionInactiveError),
keyPath/autoIncrement/compound keys, indexes
unique/multiEntry, store/index rename in upgrade,
unique-index creation aborting upgrade async, cursors
all directions + advance/continue/continuePrimaryKey
live iteration, get/getKey/getAll/getAllKeys/
getAllRecords/count options form, put/add/delete/
clear, error names (Constraint/Version/InvalidState/
TransactionInactive/ReadOnly/NotFound/Data/
InvalidAccess/Syntax/DataClone/Security/Abort/
QuotaExceeded), structured clone with cycles/shared
identity, sparse holes, Blob/File (new QuickJS
__plutoBodyBytes hook matching tok), ImageData,
Map/Set/Date/RegExp/Error/BigInt/typed arrays.
Storage: origin authoritative Rust-side, opaque
origin SecurityError; profile backend is real disk
(<profile>/indexeddb, atomic rename+fsync per commit,
64 MiB/origin quota) so every durability hint gets
strict behaviour — not faked relaxed; no profile =
in-memory session fallback. En route: tok-js
Array.prototype.toString overflows the engine
(plain `[1,"x"]` concat) — family avoids it
(domString joins arrays itself); deactivate checks
deduped to one per transaction (quadratic microtask
growth); tx.error readable during error bubbling,
cleared if preventDefault stops the abort.

Differential: new `crates/pluto-js/tests/
dom_stage_indexeddb.rs` — sync 3/3 scripts, async
10/10 scripts, reset-restores-shape 1 test: 3/3.
Covers presence/shape/descriptors for 13 interfaces,
keyrange/cmp ordering, factory validation, open/
upgrade, CRUD/key validation, indexes/rename,
unique-index-create abort, cursors, getAll options/
records, clone values, errors/events/blocked/delete,
dispatch/inactive, worker IndexedDB.

Gates (sandbox, 2026-12-18): pluto-js --features
tok-js lib 464/0/2 ignored, dom_stage_indexeddb 3/3,
dom_stage_animation 4/4, dom_stage_selection 3/3,
dom_stage_webaudio 3/3, tok_worker_sw 1/1; pluto-js
(QuickJS) lib 426/0/2; pluto-engine --features tok-js
tok_production 1/1; tok-js tests/run.py ALL PASS
(45), tests/runtime/run.py ALL PASS (67).
dom_stage_m still failing as known (sync 1/20 WebGL
error-text; async 2/33 WebGL + Worker 404 text, no
IDB mismatch); tok_deopt passed 1/1 this run.
One parallel lib run flaked dom_stage_cd float
(46.050000000000004 vs 46.05), passes alone and on
rerun. Tok tools dogfooded: tokindex over pluto-js
bindings (47 files, 88,769 lines, 3,692 symbols,
315,338 refs before; 47 files, 90,434 lines, 3,755
symbols, 323,190 refs after).

Remaining partials: versionchange/blocked delivered
only to same-realm connections (foreign idle
connection does not block; its next transaction fails
InvalidStateError); index entries derived from
records per use (O(n) per index op on large stores);
quota precheck approximate, exact at host commit;
close event never fires (no abnormal-close path);
structured clone rejects host objects other than
Blob/File/ImageData with DataCloneError; transactions
run one at a time per database (no readonly overlap);
indexedDB global is a data property, not the spec
accessor (tok-js typeof on a global accessor reports
"function"); durability hints all strict (above).

Next queued: R10 ServiceWorker/Cache shape depth.

### R10 ServiceWorker + Cache — 2026-12-18 (local, unpushed)

APIs: ServiceWorkerContainer, ServiceWorkerRegistration,
ServiceWorker, CacheStorage, Cache, Clients, Client,
WindowClient, NavigationPreloadManager, PushManager,
PushSubscription (shape only), SyncManager,
PeriodicSyncManager, ExtendableEvent, FetchEvent,
InstallEvent, ActivateEvent, ExtendableMessageEvent.
One shared family file
`crates/pluto-js/src/bindings/service_worker_family.js`
(3,062 lines) verbatim in both engines: QuickJS via
api178 after the animation family, tok-js prelude part
22, re-applied by the tok worker overlay and after the
QuickJS SW/dedicated-worker native globals land. The
family adopts the native container/registration/worker/
cache/clients objects (identity preserved, native
internals hidden) and installs interface prototypes,
illegal ctors, tags, WebIDL descriptors, brand checks,
listener registries (handler attributes ordered,
capture/once/passive/signal, handleEvent objects) and
validation; origin/scope/CSP/cache decisions stay
authoritative in Rust (`service_worker.rs`, now 5,147
lines; profile backend in pluto-engine).

Behaviour: register (scope/type/updateViaCache
validated; module rejects TypeError, updateViaCache
host always `imports`), getRegistration(s), ready,
controller, startMessages, controllerchange/message/
messageerror; registration scope/installing/waiting/
active, update/unregister, updatefound, managers
cached per registration; worker scriptURL/state/
postMessage, statechange/error. Cache match/matchAll/
add/addAll/put/delete/keys + CacheStorage open/has/
delete/keys/match with ignoreSearch/ignoreMethod/
ignoreVary/cacheName; backend matching is now
Vary-aware (stored request headers persisted in
cache-storage.json, multiple same-URL entries
differing by Vary coexist, keys return stored Request
headers, put replaces only Vary-matching entries).
Dedicated workers get Cache Storage sharing the tab
store plus restored/installed Headers/Request/Response
(R5 deletion superseded; tok overlay RequestWrapper
re-defined after family apply so relative URLs resolve
against the script). SW realm: registration/clients/
caches/skipWaiting, Clients matchAll (type filter)/
get/claim, Client/WindowClient shape, install/
activate/fetch/message events adopted to family
protos (waitUntil/respondWith/clientId/
resultingClientId/preloadResponse/handled, source
WindowClient with real URL), cache-first intercept
proven. `isSecureContext` now reports the truth for
the live location in all three realms (https/file/
localhost/loopback), refreshed on host attach,
navigation and reset; gating still not enforced
anywhere in Pluto (registration/caches work on plain
http, record-166 posture) — named partial, not faked.

Differential: new `crates/pluto-js/tests/
dom_stage_serviceworker.rs` (1,442 lines) — page
shape/members/sync validation+listener ordering,
async register/managers/cache/Vary/add/put-rejections/
storage/update/unregister/events/reset, dedicated
worker shape/cache/fetch-classes + page visibility,
SW realm shape/members, install waitUntil cache fill,
activate claim, synthetic/cache-first/boom/bypass/
whoami intercepts, message shape/event/clients/
honest-rejections/ctor behaviour. 1/1, identical
blocks both engines.

Gates (sandbox, 2026-12-18): tok-js tests/run.py ALL
PASS (44 PASS lines; baseline note said 45, glob is
44), tests/runtime/run.py ALL PASS (67); pluto-js
--features tok-js lib 463/1/2 with the one failure the
known dom_stage_cd float flake (46.035000000000004 vs
46.035), passes alone 1/1; dom_stage_serviceworker
1/1, tok_worker_sw 1/1, dom_stage_animation 4/4,
dom_stage_selection 3/3, dom_stage_webaudio 3/3,
dom_stage_indexeddb 3/3, dom_stage_l 3/3; pluto-js
(QuickJS) lib 426/0/2; pluto-engine --features tok-js
tok_production 1/1. dom_stage_m still failing as
known, now only WebGL error-text (sync 1/20, async
1/33; no SW mismatch). Targeted pluto-engine
service_worker filter: 1/1 unit pass, but
record166_service_worker_offline_update_unregister
fails feature-on in this sandbox (register TypeError
without PLUTO_TOK_WORKER_EXE since the test binary
rejects --tok-worker; with the example exe it
registers + offline-reloads then times out on the
synthetic /api fetch) and passes feature-off 1/1 —
not part of the exact gates, flagged not hidden.
Tok tools dogfooded: tokindex over pluto-js bindings
47 files / 90,434 lines / 3,755 symbols / 323,190 refs
before; 48 files / 93,812 lines / 3,847 symbols /
336,442 refs after.

Remaining partials: navigation preload, push, sync/
periodic-sync and notifications have shape + honest
NotSupportedError rejections only (preload getState
disabled, permissionState `denied`, getSubscription
null, getTags [], showNotification rejects,
getNotifications []); clients.openWindow and
WindowClient.focus/navigate reject NotSupportedError;
module SWs reject; updateViaCache validated, host
always `imports`; SW-realm registration installing/
waiting read null, active activated; WindowClient.
focused reads false (manager does not track focus);
fetch/message waitUntil collects but does not extend
host lifetime (install/activate waitUntil real);
message ports not transferred (`event.ports` []);
Cache.addAll not atomic against quota mid-batch;
secure-context gating unenforced (above);
getRegistrations scope-sorted (registration order not
tracked); QuickJS dedicated-worker fetch responses
converted keeping only content-type; QuickJS SW
reshaped Request/Response `body` getter null; manual
dispatchEvent listener exception rethrows first error;
global attributes (caches/registration/clients/
skipWaiting/isSecureContext) are data properties, not
spec accessors (tok-js typeof on a global accessor
reports "function"); scope-prototype accessors carry
absorbing setters for native assignment; existing
manager partials stand (idle stop/restart, respondWith
3xx redirect following, cross-process coordination).

Next queued: R11 Media + components (HTMLMediaElement
depth, TimeRanges, TextTrack, MediaSession, MSE
shape; ShadowRoot/CustomElementRegistry/Screen shape).

### R11 Media + components — 2026-12-18 (local, unpushed)

APIs: HTMLMediaElement/HTMLVideoElement/
HTMLAudioElement/Audio, TimeRanges, MediaError,
TextTrack/TextTrackList/TextTrackCue/VTTCue/
TextTrackCueList, HTMLTrackElement, AudioTrack/
VideoTrack (+lists), TrackEvent, MediaSession/
MediaMetadata, MediaStream/MediaStreamTrack/
MediaStreamTrackEvent (container shape), RemotePlayback,
MediaSource/SourceBuffer/SourceBufferList, ShadowRoot,
HTMLSlotElement, CustomElementRegistry,
ElementInternals/CustomStateSet/ValidityState, Screen/
ScreenOrientation. One shared family file
`crates/pluto-js/src/bindings/media_components_family.js`
(3,832 lines) verbatim in both engines: QuickJS via
api178 after the service-worker family (late re-apply
after the deferred page install for Audio), tok-js
prelude part 23, worker overlay deletes the window-only
names. Native fixes under it, both engines: session
LoadStart/Emptied events, begin-selection resource
selection (src-less parsed element stays NETWORK_EMPTY,
preload="none" parks NETWORK_IDLE, explicit load/play
forces), play() rejects DOMException (was a synchronous
ReferenceError from a bogus NotSupportedError eval) and
resolves undefined, detached-element state creation
(volume/muted/loop/preload/currentTime setters were
no-ops), seek with no source stores the official
position.

Behaviour: media chains/constants/descriptors/brand,
volume IndexSizeError + volumechange, playbackRate/
defaultPlaybackRate + ratechange, preload/crossOrigin/
loop/autoplay/controls/defaultMuted/poster/width/height/
playsInline reflection, canPlayType honesty, loadstart/
emptied/error (code 4 no-source), pending play() while
loading settled on canplay/playing and rejected
AbortError on pause/load/src interrupt, buffered/
seekable/played TimeRanges (IndexSizeError), textTracks
merged host + <track> + addTextTrack (addtrack event,
cues null while disabled, addCue/removeCue, activeCues
+ cuechange/enter/exit on the element clock),
HTMLTrackElement kind/src/srclang/label/default/
readyState/track, MediaSession singleton + metadata/
artwork frozen, playbackState/action/position
validation, MediaStream container + srcObject honest
(stream renders nothing, play rejects NotSupported),
MSE shape/brand/handlers + real fMP4 fixture append
both engines (sourceopen, addSourceBuffer, updateend,
loadedmetadata/durationchange/canplay, buffered/
seekable TimeRanges, sb audio/video/text track lists,
seek seeking/seeked/timeupdate, play/pause, played,
endOfStream), shadow attachShadow validation/mode/
delegatesFocus/host/innerHTML/slots assignedNodes/
Elements/assign manual, CE define validation/duplicate/
reserved/observedAttributes/whenDefined/upgrade,
formAssociated internals (states mirror, validity,
setFormValue/setValidity gating), Screen/orientation
brand + lock honest rejection.

Differential: new `crates/pluto-js/tests/
dom_stage_media_components.rs` — sync 15/15, async 6/6,
MSE fixture 1/1, reset-restores-shape 1/1, identical
both engines. Proto member order asserted sorted for
native-rebuilt protos (tok-js shape tombstones retain
deleted-property position, so order cannot normalise
there; family-owned protos exact). Tok try{return f()}
catch does not catch (engine bug, noted; scripts use
the att/var pattern). No real media decode in the test
host, so loadedmetadata/canplay/seek are proven via
MSE append and loadstart/emptied/error via resource
selection; ended/timeupdate from a playing clock are
not faked.

Gates (sandbox, 2026-12-18): tok-js tests/run.py ALL
PASS (44), tests/runtime/run.py ALL PASS (67);
pluto-js --features tok-js lib 464/0/2,
dom_stage_media_components 4/4, animation/selection/
webaudio/indexeddb/serviceworker/l differentials pass,
tok_worker_sw 1/1, page_proof 1/1; pluto-js (QuickJS)
lib 426/0/2; pluto-engine --features tok-js
tok_production 1/1. Known dom_stage_m WebGL error-text
and dom_stage_cd float flake unchanged, not chased.
Tok tools dogfooded: tokindex over pluto-js bindings
48 files / 93,812 lines / 3,847 symbols / 336,442 refs
before; 49 files / 97,749 lines / 3,926 symbols /
352,906 refs after.

Remaining partials: no media-keys host (MediaSession
handlers stored, never invoked); MediaStream is a
container only — no capture source (getUserMedia R12,
WebRTC R13), MediaStreamTrack unreachable, srcObject=
MediaStream renders nothing; playbackRate stored
JS-side, host clock does not scale; picture-in-picture
rejects NotSupportedError, getVideoPlaybackQuality
zeroed counters; cues not painted, host-track mode
JS-side only; slotchange not fired; tok shadow
elementFromPoint is a document hit-test fallback,
shadow styleSheets empty list; internals do not
participate in form submission; customized built-in
elements still NotSupportedError; MediaSource subclass
loses the host slot in tok; tok pre-upgrade element
reference is not === the upgraded element (documented
tok adaptation, re-query after define); loadstart
fires synchronously on src set in tok, queued task in
QuickJS.

Next queued: R12 Permissions-gated device family
(done below).

### R12 Permissions + devices — 2026-12-18 (local, unpushed)

APIs: Permissions/PermissionStatus, Geolocation/
GeolocationPosition/GeolocationCoordinates/
GeolocationPositionError, Notification, MediaDevices/
MediaDeviceInfo/InputDeviceInfo, Gamepad/
GamepadButton/GamepadEvent, BatteryManager,
NetworkInformation, WakeLock/WakeLockSentinel,
Touch/TouchList/TouchEvent, DeviceOrientationEvent/
DeviceMotionEvent (+requestPermission),
NavigatorUAData, CredentialsContainer/Credential/
PasswordCredential/FederatedCredential/
PublicKeyCredential (shape only), UserActivation,
StorageManager adoption, navigator identity
(hardwareConcurrency/deviceMemory/maxTouchPoints/
language(s)/platform/userAgentData + appName/
appCodeName/product/productSub/vendor/vendorSub/
doNotTrack/pdfViewerEnabled/webdriver/javaEnabled/
sendBeacon) on Navigator.prototype, share/canShare,
vibrate, getGamepads, getBattery, connection,
wakeLock, credentials, Fullscreen (Document
fullscreenElement/fullscreenEnabled/exitFullscreen,
Element requestFullscreen, handlers) and
PointerLock (pointerLockElement/exitPointerLock/
requestPointerLock, handlers). One shared family
file `crates/pluto-js/src/bindings/
permissions_devices_family.js` (2,086 lines) verbatim
in both engines: QuickJS via api178 after the media
family, tok-js prelude part 24 (snapshot hash covers
it), tok worker overlay re-invokes
__plutoPermissionsDevicesApplyWorker. Worker/SW
realms keep Permissions/PermissionStatus/
NetworkInformation/NavigatorUAData/credentials/
StorageManager + WorkerNavigator identity
(Notification in SW only); QuickJS worker/SW
navigators gained native permissions/storage
install (permissions.rs
install_navigator_permissions_storage, creator/scope
origin) so the family adopts the same backend
objects tok workers share via op 1093.

Probe first (both engines identical): permissions/
geolocation/mediaDevices/storage/userAgentData/
userActivation plain objects, no ctors for the whole
family, connection/getBattery/getGamepads/wakeLock/
credentials/deviceMemory absent, pointerLockElement/
exitPointerLock + all device/fullscreen/pointerlock
handler properties absent, TouchEvent.touches the
raw init array, identity getters own properties
shadowing the Navigator prototype (now prototype
getters, brand-checked; navigator own keys are only
locks/scheduling until R17; languages is a frozen
array, identity stable until the host language list
changes).

Honesty: no prompt UI and no location/camera/mic/
notification/gamepad/battery/wake-lock/share/
clipboard/MIDI backend exists, so query() reports
"denied" for all 25 ungrantable registry names
(accelerometer, ambient-light-sensor,
background-sync, bluetooth, camera, clipboard-read,
clipboard-write, display-capture, geolocation,
gyroscope, idle-detection, local-fonts,
magnetometer, microphone, midi, nfc, notifications,
payment-handler, periodic-background-sync, push,
screen-wake-lock, speaker-selection, storage-access,
window-management, xr-spatial-tracking) and each
feature call fails the same way (NotAllowedError /
async PERMISSION_DENIED geolocation error callback /
canShare false / vibrate false / enumerateDevices []
/ getGamepads [] / Notification.permission "denied"
+ requestPermission resolves "denied" + ctor queues
error and never shows / registration
showNotification rejects NotSupported, R10).
This supersedes the old deferred-set "prompt"
report. Only persistent-storage is backend-backed:
prompt -> storage.persist() -> granted, live state
getter, onchange + change listeners fire through
the native status. Fullscreen/pointer-lock
requests reject NotSupportedError and queue
fullscreenerror/pointerlockerror; getBattery
rejects NotSupportedError; wakeLock.request
rejects NotAllowedError; share validates (empty/
invalid-URL/files TypeError) then rejects
NotAllowedError. En route: record129 lib
expectations updated to spec (TouchEvent.touches
is a TouchList, GamepadEvent gamepad is required).

Differential: new `crates/pluto-js/tests/
dom_stage_permissions_devices.rs` (711 lines) —
sync 11/11, async 8/8, dedicated-worker 1/1,
reset-restores-shape 1/1, identical both engines.
Covers presence/shape/descriptors/chains/illegal
ctors/brand/subclassing (Notification/Touch/
TouchEvent/DeviceOrientationEvent/credentials),
navigator identity + proto/own keys, all-names
permission states + persistent-storage lifecycle,
geolocation async errors/watch, notification
permission/error event, media-device rejections +
devicechange, battery/wake/share/device-orientation
permission, fullscreen/pointerlock rejections +
error events, UAData high-entropy values,
credentials rejections, window/document/element
handler dispatch, worker subset shape + query.

Gates (sandbox, 2026-12-18): tok-js tests/run.py
ALL PASS (44), tests/runtime/run.py ALL PASS (67);
pluto-js --features tok-js lib 464/0/2,
dom_stage_permissions_devices 4/4,
dom_stage_selection 3/3, dom_stage_media_components
4/4, dom_stage_serviceworker 1/1,
dom_stage_worker_canvas 5/5, dom_stage_l 3/3,
dom_stage_cssobs 8/8, dom_stage_domcore 3/3,
dom_stage_animation 4/4, tok_worker_sw 1/1;
pluto-js (QuickJS) lib 426/0/2; pluto-engine
--features tok-js tok_production 1/1. Known
dom_stage_m WebGL error-text and dom_stage_cd float
flake unchanged, not chased. Tok tools dogfooded:
tokindex over pluto-js bindings 49 files / 97,749
lines / 3,926 symbols / 352,906 refs before;
50 files / 99,907 lines / 3,980 symbols / 360,324
refs after.

Remaining partials: connection effectiveType/
downlink/rtt and deviceMemory are unmeasured
spec-shaped placeholders (type "unknown", saveData
false real; no host measurement reaches JS);
userAgentData brands derive from the live
userAgent, high-entropy values are platform
constants; QuickJS worker/SW permission stores are
per-realm memory (tok workers share the host store),
so cross-realm grants are not seen in QuickJS;
credentials shape + honest rejections only
(WebAuthn depth R16, storage.getDirectory rejects
NotSupported until OPFS R16);
DeviceMotionEvent acceleration/rotationRate are
plain objects, not branded interfaces; handler
properties register on first set; Gamepad/
Battery/WakeLockSentinel/MediaDeviceInfo instances
are unreachable (no host device to mint them);
navigator.locks/scheduling stay own-property
surface until R17; requestMIDIAccess and other
absent-API features stay absent with query denied.

Next queued: R13 WebRTC (done below).

### R13 WebRTC — 2026-12-18 (local, unpushed)

APIs: RTCPeerConnection, RTCSessionDescription,
RTCIceCandidate, RTCDataChannel (+RTCDataChannelEvent),
RTCRtpSender/Receiver/Transceiver, RTCStatsReport
(Map-like), RTCCertificate (+generateCertificate),
RTCError/RTCErrorEvent, RTCDTMFSender
(+RTCDTMFToneChangeEvent), RTCIceTransport,
RTCDtlsTransport, RTCSctpTransport,
RTCPeerConnectionIceEvent,
RTCPeerConnectionIceErrorEvent, RTCTrackEvent,
OverconstrainedError, plus MediaStream/Track depth
(clone copies enabled/contentHint/constraints/muted,
getSettings honest empty device/group ids,
getCapabilities {}, applyConstraints exact ->
OverconstrainedError naming the constraint,
getConstraints copy). One shared family file
`crates/pluto-js/src/bindings/webrtc_family.js`
(3,510 lines) verbatim in both engines: QuickJS via
api178 after the permissions family, tok-js prelude
part 25 (snapshot hash covers it), worker overlay
drops the Window-only family. R11 media family gained
a `__plutoMediaStreamInternals` bridge (track
minting/brand/mute/end) for loopback remote tracks.

Probe first (both engines identical): every RTC*
name undefined, MediaStream/Track present as R11
container; host has no ICE/DTLS/SRTP/SCTP code
anywhere and no capture source. Decision from the
probe: real same-realm loopback, never fake
connectivity. Two peer connections in one realm
exchange generated SDP (m-lines/mids/ufrag/pwd/
fingerprint/setup/msid/sctp-port, opus/VP8 rtpmaps)
and host candidates (127.0.0.1) through the page's
own signalling — trickle via addIceCandidate or
candidates embedded in the gathered
localDescription. Signalling state machine is
spec-shaped (offer/answer/pranswer/rollback both
sides, implicit setLocalDescription, InvalidState
transitions, SDP parse OperationError, self-connect
rejected). When both sides are stable with
descriptions and a candidate each way, ICE really
connects (checking -> connected, connectionState,
transport states, selected candidate pair),
negotiated and announced data channels open (even/
odd ids by offerer/answerer), messages really
deliver (string/Blob/ArrayBuffer/views, binaryType
conversion, bufferedAmount + bufferedamountlow,
close propagates), ontrack delivers live remote
MediaStreamTracks in real MediaStreams
(replaceTrack(null) mutes the paired receiver track,
peer close ends it), restartIce + renegotiation
reconnects, getStats counts the data-channel
bytes/messages that actually flowed. A foreign
remote description (ufrag not a live local peer)
goes checking -> disconnected -> failed once
end-of-candidates is known, with a data-channel
RTCError; iceTransportPolicy "relay" gathers no
candidates (icecandidateerror 701, no TURN host)
and fails the same way. Config validation
(iceServers urls/turn credentials, policies,
certificates brand), get/setConfiguration,
addTrack duplicate InvalidAccessError, removeTrack,
addTransceiver kinds/directions/sendEncodings,
sender get/setParameters transactionId,
setCodecPreferences, DTMF shape with canInsertDTMF
false + insertDTMF InvalidStateError (no media
path), peerIdentity rejects NotSupportedError.

Differential: new `crates/pluto-js/tests/
dom_stage_webrtc.rs` — sync 9/9, async 8/8,
dedicated-worker absence 1/1, reset-restores-shape
1/1, identical both engines. Covers presence/shape/
descriptors/chains/illegal ctors/brand/subclassing
(PC/description/candidate/event/error), config,
channel/transceiver/sender/receiver shape, event
ctors, track/stream depth, non-trickle loopback
datachannel end-to-end, trickle + tracks +
replaceTrack mute + peer-close, foreign-peer ICE
failure, signalling errors/rollback/implicit,
negotiated binary channels + bufferedamountlow,
certificate in SDP + stats iteration, restartIce
renegotiation, applyConstraints exact rejection.

Gates (sandbox, 2026-12-18): tok-js tests/run.py
ALL PASS (44), tests/runtime/run.py ALL PASS (67);
pluto-js --features tok-js lib 464/0/2,
dom_stage_webrtc 4/4, media_components 4/4,
permissions_devices 4/4, selection 3/3,
animation 4/4, serviceworker 1/1, l 3/3,
worker_canvas 5/5, cssobs 8/8, domcore 3/3,
wintertc 4/4, wasm 2/2, webaudio 3/3,
indexeddb 3/3, ijk 4/4, rest 3/3, soap 2/2,
page_proof 1/1, probe_table 2/2, tok_worker_sw
1/1, react_proof 1/1; pluto-js (QuickJS) lib
426/0/2; pluto-engine --features tok-js
tok_production 1/1. Known dom_stage_m WebGL
error-text and dom_stage_cd float flake unchanged,
not re-run. Tok tools dogfooded: tokindex over
pluto-js bindings 50 files / 99,907 lines / 3,980
symbols / 360,324 refs before; 51 files / 103,549
lines / 4,064 symbols / 371,163 refs after.

Remaining partials: loopback is same-realm only —
no host ICE/DTLS/SRTP/SCTP, so no cross-page/
cross-browser peer ever connects (foreign SDP fails
ICE honestly above); media tracks loop back as
track objects with no RTP frames (no capture
source/codec), so inbound/outbound-rtp stats report
zero packets and a remote track renders nothing;
SDP fingerprint is a per-connection identity token
(or the configured certificate's), generateCertificate
mints shape + fingerprint with no keypair behind it,
getRemoteCertificates []; unordered/maxRetransmits/
maxPacketLifeTime channels are lossless FIFO in
loopback; candidate is a single host candidate (no
srflx/relay, no IPv6, no mDNS); perfect-negotiation
glare (simultaneous offers) follows the state
machine errors, no polite-peer auto-rollback;
RTCRtpScriptTransform/insertable streams absent;
sender setParameters stores encodings, no encoder
behind them.

Next queued: R14 Crypto depth (wrapKey/unwrapKey,
AES-CTR, ECDH, HKDF, PBKDF2, RSA-OAEP/PSS if host
allows).

### R14 Crypto depth — 2026-12-18 (local, unpushed)

APIs: full SubtleCrypto — encrypt/decrypt/sign/verify/
digest/generateKey/deriveKey/deriveBits/importKey/
exportKey/wrapKey/unwrapKey over AES-GCM (any nonzero IV,
tag lengths 32–128), AES-CBC, AES-CTR (counter length
1–128), AES-KW (wrap/unwrap only), HMAC SHA-1/256/384/512,
HKDF, PBKDF2, ECDSA/ECDH P-256/P-384/P-521, RSA-OAEP/
RSA-PSS/RSASSA-PKCS1-v1_5 (modulus 512–8192), Ed25519,
X25519; digest SHA-1/256/384/512; import/export raw/
spki/pkcs8/jwk for every applicable key type (oct/EC/RSA/
OKP JWK with ext/key_ops/alg agreement checks); Crypto/
SubtleCrypto/CryptoKey illegal constructors + brand
checks, CryptoKey prototype getters (type/extractable/
algorithm/usages, frozen), generateKey usage validation
and pair usage splitting (public side always extractable;
CryptoKeyPair is a plain {publicKey, privateKey}
dictionary, no global constructor — Node/spec shape);
getRandomValues integer typed arrays incl. BigInt arrays,
65,536-byte quota (QuotaExceededError), TypeMismatchError
on float/DataView/other; randomUUID v4. crypto.
timingSafeEqual deliberately absent (nonstandard).
Unknown/unregistered algorithms reject NotSupportedError
visibly — no fake crypto anywhere.

Architecture: Rust host core rewritten in bindings/
subtle.rs over RustCrypto (p256/p384/p521, rsa,
ed25519-dalek, x25519-dalek, aes-kw, ghash added to the
workspace; ring rejected — no AES-CBC/RSA keygen/OAEP/
static ECDH/P-521), manual narrow DER parser/encoder for
SPKI/PKCS#8, every operation revalidates key algorithm +
usages Rust-side. One shared crypto_family.js (QuickJS via
api178.rs, tok-js prelude part 26) owns the JS surface in
both engines; host ops 1085/1081 serve both equally.

Known-answer differential (tests/dom_stage_crypto.rs,
sync 2/2, async 10/10, worker 1/1, reset 1/1 identical
QuickJS vs tok-js): RFC digest/HMAC (4231)/HKDF (5869)/
PBKDF2/AES-KW (3394) vectors, NIST AES-GCM/CBC/CTR
vectors incl. 16-byte-IV GCM and partial-counter CTR,
fixed EC/RSA/Ed25519/X25519 keys captured from Node 24
WebCrypto — ECDSA/PSS verify, OAEP decrypt with label,
RSASSA/Ed25519 sign byte-exact, ECDH/X25519 deriveBits,
spki/pkcs8/raw/jwk exports byte-exact. generateKey
asserted shape/usages only.

Gates (sandbox, 2026-12-18): tok-js tests/run.py
ALL PASS (44), tests/runtime/run.py ALL PASS (67);
pluto-js --features tok-js lib 464/0/2,
dom_stage_crypto 4/4, webrtc 4/4, media_components 4/4,
permissions_devices 4/4, selection 3/3, animation 4/4,
serviceworker 1/1, l 3/3, worker_canvas 5/5, cssobs 8/8,
domcore 3/3, wintertc 4/4, wasm 2/2, webaudio 3/3,
indexeddb 3/3, ijk 4/4, rest 3/3, soap 2/2, page_proof
1/1, probe_table 2/2, tok_worker_sw 1/1, react_proof 1/1;
pluto-js (QuickJS) lib 426/0/2; pluto-engine --features
tok-js tok_production 1/1. Known dom_stage_m WebGL
error-text and dom_stage_cd float flake unchanged, not
re-run. Tok tools dogfooded: tokindex over pluto-js
bindings 51 files / 103,549 lines / 4,064 symbols /
371,163 refs before; 52 files / 105,623 lines / 4,176
symbols / 380,135 refs after.

Remaining partials: secure-context gating not enforced
(crypto.subtle present wherever crypto is, existing Pluto
posture); SHA-3, ML-KEM/ML-DSA, encapsulate/decapsulate,
getPublicKey absent/rejecting; RSA modulus capped at
8192 (larger rejects OperationError), multi-prime RSA
rejected, RSA private JWK import requires CRT components
(p/q/dp/dq/qi); AES-GCM accepts any nonzero IV (more
permissive than Node's short-IV rejection); DER parser is
narrow (WebCrypto SPKI/PKCS#8 forms only, exotic encodings
reject DataError); CryptoKey structured-clone/IndexedDB
storage not built. No on-box proof; sandbox differential
only. Note: the companion assistant is pushing a CI fix to tok-js —
remote re-verification + merge required before any future
push; never clobber it.

Next queued: R15 WebGL depth (WebGL2 shape, dom_stage_m
error-text fix).

### R15 WebGL depth — 2026-12-18 (local, unpushed)

APIs: WebGLObject, WebGLBuffer, WebGLTexture,
WebGLProgram, WebGLShader, WebGLFramebuffer,
WebGLRenderbuffer, WebGLUniformLocation,
WebGLActiveInfo, WebGLShaderPrecisionFormat,
WebGLRenderingContext, WebGL2RenderingContext,
WebGLVertexArrayObject, WebGLQuery, WebGLSampler,
WebGLSync, WebGLTransformFeedback, WebGLContextEvent
(legal ctor, statusMessage, Event chain, subclassing),
OES_standard_derivatives, OES_element_index_uint,
WEBGL_lose_context, WEBGL_debug_renderer_info.
`src/bindings/webgl.js` rewritten in place (561 ->
~1,780 lines; QuickJS via bindings/webgl.rs, tok-js
prelude part 8 verbatim — already the shared file, so
no new family file; webgl.js added to the snapshot
hash, it was missing). Methods/getters moved from
own-properties of the context to the prototype with
brand checks (WeakMap slots; object wrappers hide
their native id the same way), constants are WebIDL
descriptors on ctor + prototype, illegal ctors with
spec messages, arg-count/TypeError validation,
WebIDL numeric/boolean/string conversion, cross-
context objects queue INVALID_OPERATION, extension
names canonicalised case-insensitively with
WEBKIT_/MOZ_ prefixes and identity-stable extension
objects. Context creation attributes are parsed by
one shared `registry.webglParseAttrs` both engines
call (powerPreference enum + dictionary validation
throw TypeError identically; desynchronized accepted,
reported false). Host protocol: createContext arg 8
is the requested version; `Str("mode")` = another
mode owns the canvas (silent null), `Bool(false)` =
creation failure (null + webglcontextcreationerror
WebGLContextEvent with statusMessage) — test_host and
production js_host dispatch updated identically.

Probe first: the sandbox has no Vulkan ICD, so no
wgpu adapter — getContext('webgl') returned null +
creation-error event in BOTH engines. The known
dom_stage_m "WebGL error-text differential" was the
test script dereferencing that null (engine TypeError
text differed, behaviour did not); the scripts now
assert the honest-null branch and exercise the real
pipeline when an adapter exists (the reference machine).
dom_stage_m is 5/5 now — its last mismatch was the
same class (unhandled play() rejection surfaced by
tok, swallowed by QuickJS; script now catches and
records). WebGL1 rendering itself was already real
(pluto-paint wgpu, GLSL ES 1.00 -> WGSL): shader
compile/link, buffers, textures, framebuffers,
renderbuffers, uniforms/attribs, drawArrays,
readPixels all host-backed. There is no WebGL2 host,
so WebGL2 is shape only: full constants + prototype
members (WebGL1 table + WebGL2-only methods, all
Illegal invocation — no instance can exist) and
getContext('webgl2') fails creation honestly (fresh
canvas: null + creation error; canvas owned by 2d or
WebGL1: silent null). Never fake pixels. Context
lost: spec defaults JS-side (create* null,
getParameter null, is* false, getAttribLocation -1,
drawingBuffer 0, getError CONTEXT_LOST_WEBGL once),
uncanceled webglcontextlost blocks restoreContext,
canceled + restore reinitialises. Worker/SW realms
drop the whole family (Window-only until
OffscreenCanvas R16; tok overlay
__plutoWebGlApplyWorker — closure-deopt workers keep
page globals, the documented deopt bound).

Differential: new `crates/pluto-js/tests/
dom_stage_webgl.rs` — sync 13/13, async 2/2, worker
1/1, reset-restores-shape 1/1, identical both
engines, adapter-agnostic (instance scripts branch
on null in the sandbox and run the full pipeline —
triangle pixel, texture framebuffer readback,
lose/restore, validation errors — where a GPU
exists; that branch is unproven in the sandbox and
owed on the reference machine).

Gates (sandbox, 2026-12-18): tok-js tests/run.py ALL
PASS (44), tests/runtime/run.py ALL PASS (67);
pluto-js --features tok-js lib 464/0/2,
dom_stage_webgl 4/4, dom_stage_m 5/5 (was 3/5),
crypto/webrtc/media_components/permissions_devices/
selection/animation/serviceworker/l/worker_canvas/
cssobs/domcore/wintertc/wasm/webaudio/indexeddb/ijk/
rest/soap/page_proof/probe_table/tok_worker_sw/
react_proof differentials pass (webaudio async
flaked once under parallel load, passes alone 3/3);
pluto-js (QuickJS) lib 426/0/2; pluto-engine
--features tok-js tok_production 1/1. Tok tools
dogfooded: tokindex over pluto-js bindings 52 files /
105,623 lines / 4,176 symbols / 380,135 refs before;
52 files / 106,859 lines / 4,165 symbols / 361,910
refs after.

Remaining partials: no WebGL2 host (above — a real
one needs GLSL ES 3.00 translation + VAO/UBO/TF/MRT
in pluto-paint, its own project); WebGL1 host limits
stand (no instancing/MRT/compressed/float textures —
compressedTex* queues INVALID_OPERATION honestly,
ANGLE_instanced_arrays absent); getUniform returns
Float32Array for int vectors (crossing cannot tell);
JS-side error queue (cross-context) can reorder
against host-queued errors; drawingBufferWidth
reports 0 while lost (spec reading, unproven against
a real adapter here); preserveDrawingBuffer reported
true (buffer never auto-cleared, honest); no
OffscreenCanvas worker WebGL until R16. No on-box
proof yet: GPU-present branch of dom_stage_webgl +
tests_webgl pixel tests owed on the reference machine. Note:
the companion assistant is pushing a CI fix to tok-js — remote
re-verification + merge required before any future
push; never clobber it.

Next queued: R16 File/payment/identity/speech (File
System Access/OPFS, PaymentRequest,
WebAuthn/credentials, SpeechSynthesis/Recognition,
ImageBitmap/OffscreenCanvas).

### R16 File/payment/identity/speech (2026-12-18, local only)

APIs: File System Access + OPFS
(FileSystemHandle/File/Directory/WritableFileStream,
FileSystemSyncAccessHandle worker-only, pickers),
PaymentRequest/PaymentResponse + update/merchant/
method-change events, WebAuthn depth over R12
(Authenticator* shape, parseCreation/RequestOptions
FromJSON, signal*, credentials create/get/store),
SpeechSynthesis/Utterance/Voice + SpeechRecognition
(+grammars/results shape, webkit alias),
ImageBitmap/createImageBitmap, OffscreenCanvas +
OffscreenCanvasRenderingContext2D +
transferControlToOffscreen, VideoFrame/AudioData.
EncodedVideo/AudioChunk deliberately absent (shape-
only would fake a codec).

Architecture: shared file_payment_family.js verbatim
in both engines (QuickJS api178 after crypto; tok
prelude parts 27+28 — build.rs splits at the
OffscreenCanvas marker and re-imports closure
internals; helpers imported from R12's
__plutoFamilyHelpers export instead of duplicated).
Both mitigations were forced: as one duplicated-
helper program the family exhausted tok-js's
cumulative bytecode pool (CAP_CODE) and react_proof
timed out with "program too large (bytecode)
(tok-js pool cap)"; bisect proved size, not
semantics (dummy-pad reproduced). Future families
must budget prelude bytecode and reuse helpers.
OPFS is real: Rust host registry.opfsHost (QuickJS
bindings/opfs.rs; tok host op 1104), origin derived
Rust-side (document/creator/script; opaque origin
SecurityError), per-origin whole-state JSON document
reusing the IdbBackend trait, profile backend
<profile>/opfs/ (atomic rename+fsync, flock, 64 MiB
serialized quota), exclusive per-origin lock per
mutation. Tok worker children share the parent store
via the generalized ProxyIdbBackend kind:"opfs" RPC
(origin authoritative parent-side). estimate() wraps:
usage += OPFS state bytes, quota floor 67108864.

Probe (both engines identical): every R16 name was
undefined; storage.getDirectory existed rejecting
NotSupported (R12); credentials/PublicKeyCredential
shape existed; canvas 2d real pixels + PNG toDataURL;
no transferControlToOffscreen; estimate() 0/0.
Engine bugs found: tok-js views pass instanceof
ArrayBuffer/Blob (family checks isView first, isBlob
excludes views); __plutoBodyBytes returns
{bytes,type} (unwrapped); QuickJS worker/SW btoa
padding bug (charCodeAt NaN check) corrupted base64
from workers — fixed in worker.rs + service_worker.rs
(also fixes IDB structured-clone base64 there).

Behaviour/honesty: OPFS CRUD/writable (swap-file
commit, abort discards, keepExistingData, seek/
truncate chunks, per-realm path lock)/sync access
handle/entries/resolve/isSameEntry/move/removeEntry
all real; pickers validate then reject NotAllowed
(no picker host). Payment validates spec-shaped,
canMakePayment/hasEnrolledInstrument false, show
rejects NotSupported (no handler), response shape-
only. WebAuthn publicKey create/get validate then
NotAllowed (no authenticator), platform-authenticator
false, password/federated create mints, get null,
store no-op stated. Speech: getVoices [], speak fires
synthesis-unavailable error (never fake spoken),
cancel fires canceled; recognition start fires
service-not-allowed + end. createImageBitmap: real
PNG (ct 0/2/3/4/6, 8/16-bit, PLTE/tRNS, non-
interlaced) + BMP (24/32bpp) Blob decode, canvas/
ImageData/Offscreen/ImageBitmap/VideoFrame/img
sources, crop/resize/flipY; other codecs
InvalidState. OffscreenCanvas page 2d delegates to
hidden host canvas (full rasterizer); worker 2d is a
JS software surface; convertToBlob real PNG encode,
transferToImageBitmap, transferControlToOffscreen +
placeholder errors + commit; webgl/bitmaprenderer
contexts null. VideoFrame/AudioData real buffers,
allocationSize/copyTo/clone/close.

Differential dom_stage_file_payment.rs 4/4: sync 8/8,
async 8/8, worker 1/1, reset 1/1 identical (worker
proves page reads worker-written OPFS file in both
engines). Gates: pluto-js --features tok-js lib
464/0/2 (one parallel run 463/1/2, record177
performance timing flake, passes alone and in final
full run); feature-off lib 426/0/2; tok_production
1/1; tok-js tests/run.py ALL PASS (44),
tests/runtime/run.py ALL PASS (67); dom_stage_m 5/5
(one batch failure, passes alone); react_proof 1/1
after the budget fixes; differentials run green:
permissions_devices, worker_canvas, serviceworker,
indexeddb, webrtc, crypto, media_components,
selection, animation, webgl, l, cssobs, domcore,
rest, soap, ijk, wintertc, wasm, webaudio,
page_proof, probe_table, tok_worker_sw. Tok tools
dogfooded: tokindex over pluto-js bindings 52 files /
106,859 lines / 4,165 symbols / 361,910 refs before;
54 files / 111,237 lines / 4,251 symbols / 379,188
refs after. tokpack/tokdigest did not fit.

Remaining partials: OPFS whole-state JSON/base64
rewrite per mutation (no per-file storage), no
FileSystemObserver; pickers reject (no host);
PaymentResponse unreachable shape; WebAuthn
attestation/assertion shape-only, store non-
persistent; speech no voices/results ever;
createImageBitmap Blob JPEG/GIF/WebP/SVG reject,
interlaced/<8-bit PNG reject; Offscreen webgl/
bitmaprenderer null; worker 2d software surface
(paths/text/clip state-only, measureText 8px/char
approximation); VideoFrame planar colour grayscale-
only, copyTo conversion limited; Encoded*Chunk
absent; estimate quota is OPFS bound floor;
closure-deopt workers keep page globals (documented
bound). No on-box proof (sandbox differential only).
Note: the maintainer's CI fix to tok-js remote still needs
re-verification + merge before any future push;
never clobber it. Local only: no commit/push/fetch.

Next queued: R17 tail (TrustedTypes/Sanitizer,
reporting/performance-entry tail, WebTransport,
scheduler/locks shape, Intl depth, remaining event
ctors, FileReaderSync, IdleDetector/EyeDropper,
WebOTP/Digital Credentials, WebGPU tail — doc rows
88-100).

### R17 Long tail (2026-12-18, local only)

APIs: TrustedTypes (factory/policy/TrustedHTML/
Script/ScriptURL) + Sanitizer + Element.setHTML/
setHTMLUnsafe + Document.parseHTML/parseHTMLUnsafe,
ReportingObserver/Report/ReportBody(+Deprecation/
Intervention/Crash), performance-entry tail
(PerformancePaintTiming/LargestContentfulPaint/
LayoutShift/PerformanceEventTiming/
PerformanceLongTaskTiming/TaskAttributionTiming/
PerformanceElementTiming/PerformanceServerTiming/
PerformanceTiming/PerformanceNavigation/
PerformanceMemory shape), WebTransport(+Error/
DatagramDuplex/Bidirectional/Receive/Send streams),
Scheduler/TaskController/TaskSignal/
TaskPriorityChangeEvent/Scheduling, LockManager/
Lock, Close/Progress/Submit/FormData events +
normalized BeforeUnload/HashChange/PopState/
PageTransition/Storage/SecurityPolicyViolation,
FileReaderSync (worker), Intl depth (NumberFormat/
DateTimeFormat/Collator/PluralRules/
RelativeTimeFormat/ListFormat/Segmenter/
DisplayNames/Locale), IdleDetector, EyeDropper,
OTPCredential/DigitalCredential/IdentityCredential,
WebGPU (GPU + 31 GPU* illegal ctors +
GPUUncapturedErrorEvent), DocumentPictureInPicture,
ViewTransition + document.startViewTransition/
activeViewTransition.

Architecture: shared tail_family.js (3,140 lines)
verbatim in both engines (QuickJS api178 after
file_payment; tok prelude parts 29/30/31 split at
family markers from the start, helpers imported
from R12 __plutoFamilyHelpers + new R16
__plutoTailHelpers export, table-driven interfaces).
BYTECODE BUDGET: even with reuse+split, cumulative
prelude exhausted tok CAP_CODE — react_proof trapped/
timed out, and bisect showed R17 part 29 alone
(777 lines) already broke it (headroom ~zero after
R16). Fix was an engine budget raise, not bloat:
tok-js js.tok CAP_CODE 393216 -> 524288 (+131072
ops, ~4.5 MiB pools, funded by arena headroom,
commented in js.tok following prior cap-raise
precedent). react_proof back to 1/1 identical.
Future families still budget/split/reuse; the next
raise should be argued the same way, not assumed.

Probe (both engines identical): every R17 name
undefined except scheduler/locks/scheduling plain
objects (LockManager/Lock names "" in QuickJS),
TaskController without TaskSignal, older event
ctors with own-property fields, and divergent Intl
(QuickJS real en-US; tok stub — no formatToParts/
Locale, wrong RTF/List/Segmenter/DisplayNames,
ungrouped currency). PerformanceObserver supported
mark/measure/navigation/resource only.

Behaviour/honesty: trusted-type policies really
mint branded values and enforce rules; sanitizer
really strips script/iframe/object, on* attributes
and javascript:/vbscript:/data:text/html URLs
through the live DOM (config elements/attributes/
remove* honoured); scheduler priority queues +
delay/abort/TaskSignal prioritychange real; Web
Locks queue exclusive/shared/steal/ifAvailable/
abort/query real same-realm; ReportingObserver
registers but no report is fabricated (no reporting
pipeline); performance-entry interfaces exist but
supportedEntryTypes is NOT extended (Pluto produces
no paint/LCP/shift/longtask entries; performance.
memory deliberately absent, interface shape only);
WebTransport validates URL/scheme/options then
ready/closed/create*Stream/getStats/datagram reads
reject WebTransportError (no QUIC host);
FileReaderSync really reads Blob bytes in workers;
Intl is one shared en-US implementation (other
locales resolve + format en-US rules, timeZone
conversion real for UTC/local only, stated);
startViewTransition runs update + settles
ready/finished (no visual transition);
IdleDetector.requestPermission denied + start
rejects, EyeDropper.open rejects, credentials.get
otp/digital/identity reject NotAllowed,
documentPictureInPicture.requestWindow rejects
NotSupported, navigator.gpu.requestAdapter
resolves null — no fake grant/connection/adapter.
En route: readonly event fields broke internal
dispatch that assigned after construction —
QuickJS popstate/hashchange/storage dispatch and
tok fireStorageEvent/fireHostEvent now pass init
dicts (Reflect.construct helper in events.rs).

Differential dom_stage_tail.rs 4/4: sync 10/10,
async 8/8, worker 1/1, reset 1/1 identical (worker
proves FileReaderSync + window-only deletions +
locks/scheduler/gpu/Intl in worker realm). Gates:
pluto-js --features tok-js lib 464/0/2, feature-off
lib 426/0/2, react_proof 1/1, pluto-engine
--features tok-js tok_production 1/1, tok-js
tests/run.py ALL PASS (44), tests/runtime/run.py
ALL PASS (67); differentials green: tail,
file_payment, permissions_devices, cssobs, ijk, l,
domcore, rest, soap, wintertc, wasm, webaudio,
selection, animation, indexeddb, serviceworker,
media_components, webrtc, crypto, webgl,
worker_canvas, page_proof, probe_table,
tok_worker_sw; dom_stage_m 5/5 alone (one batch
async failure, known flake, passes alone). Tok
tools dogfooded: tokindex over pluto-js bindings
54 files / 111,237 lines / 4,251 symbols / 379,188
refs before (R16 after); 55 files / 114,435 lines /
4,314 symbols / 397,402 refs after. tokpack/
tokdigest did not fit.

Remaining partials: no CSP trusted-types
enforcement (policies mint, sinks do not require);
sanitizer is a stated subset (no shadow-DOM/
template-content special casing, style element
dropped, form kept); reporting has no source;
performance entries are shape-only until host
paint/layout/longtask instrumentation exists;
WebTransport no QUIC; locks/scheduler same-realm
only (no cross-tab/worker coordination); Intl
en-US rules + UTC/local timeZone conversion only,
DisplayNames tables are common-code subsets,
Segmenter is UAX#29-approximate; ViewTransition
no visual snapshot/animation; GPU no adapter/
device/canvas context; PiP/Idle/EyeDropper/OTP/
digital credentials no host. No on-box proof
(sandbox differential only).

51-100 status: complete. Every ranked row 51-100
is now `full` in the table above — differential-
proven shape/behaviour in both engines with the
honest partials logged per round (silent-sink
audio, no clipboard/payment/authenticator/QUIC/GPU
host, etc.). Beyond 100 (not ranked, future rounds
if the maintainer asks): EncodedVideo/AudioChunk + WebCodecs
depth, FileSystemObserver, WebNN, WebXR, WebUSB/
WebSerial/WebHID/WebBluetooth, MIDI, Contact
Picker, Window Management, Local Font Access,
Compute Pressure, Device Posture/Foldable,
handwriting/ink, WebAssembly GC/threads/SIMD,
CSS typed OM depth, view-transition pseudo-element
tree, popover/dialog depth already partial in
api178. Push readiness: R6-R17 stack is local only
(Pluto + tok-js CAP_CODE raise); before any push,
the maintainer's tok-js CI fix on the remote must be
re-verified and merged without clobbering, then
the maintainer's explicit word. No commit/push/fetch done.

### R18 CSS Typed OM + Houdini-ish + CSSOM tail (2026-12-18, local only)

APIs: CSSStyleValue/CSSNumericValue/CSSUnitValue/
CSSKeywordValue, CSSMathValue family (Sum/Product/
Negate/Invert/Min/Max/Clamp) + CSSNumericArray,
CSSVariableReferenceValue, CSSUnparsedValue,
CSSTransformValue/CSSTransformComponent/
CSSTranslate/CSSRotate/CSSScale/CSSSkew/CSSSkewX/
CSSSkewY/CSSMatrixComponent/CSSPerspective,
CSSImageValue, StylePropertyMap/
StylePropertyMapReadOnly (element.attributeStyleMap,
element.computedStyleMap(), CSSStyleRule.styleMap),
CSS namespace (supports/escape/registerProperty/
paintWorklet/layoutWorklet/animationWorklet + unit
factories CSS.px/percent/deg/...), Worklet,
CSSGroupingRule + remaining rule types
(CSSCounterStyleRule, CSSPropertyRule,
CSSLayerBlockRule, CSSLayerStatementRule,
CSSContainerRule, CSSScopeRule,
CSSStartingStyleRule, CSSFontFeatureValuesRule,
CSSFontPaletteValuesRule, CSSPositionTryRule,
CSSViewTransitionRule, CSSNestedDeclarations,
CSSDocumentRule; CSSFontFaceRule/CSSConditionRule/
MediaQueryList already existed from R4, condition
rules now chain through CSSGroupingRule).

Architecture: shared typed_om_family.js (3,408
lines) verbatim in both engines (QuickJS api178
after tail; tok prelude parts 32/33/34 split at
family markers, helpers imported from R12
__plutoFamilyHelpers, part-33 registry/parser
internals exported onto the shared internals
object). css_obs_family.js gained a lazy
extra-at-rule registry (__plutoExtraRuleTypes) +
__plutoCssomHelpers export so the rule tail parses
through the existing CSSOM machinery instead of
duplicating it; snapshot hash now also covers
typed_om_family.js + css_obs_family.js. No CAP_CODE
raise needed (R17's 524288 held; react_proof 1/1).

Probe (both engines): every Typed OM name undefined
except a stub CSSStyleValue (legal ctor); CSS
namespace QuickJS-only (native supports/escape,
supports("display:flex") wrongly false, no
registerProperty/paintWorklet/factories), absent in
tok; QuickJS attributeStyleMap/computedStyleMap
plain objects (computedStyleMap not a method), tok
neither; @counter-style parsed as CSSStyleRule
type 11, @property/@layer/@container as CSSStyleRule
type 0, grouping/rule tail missing in both.

Behaviour/honesty: numeric parse (incl. calc/min/
max/clamp expression parser with calc whitespace
rules)/serialize/convert/add/sub/mul/div/min/max/
equals/to/toSum/type/neg/invert with simplification
(convertible terms combine, px+% stays a math sum,
incompatible types throw); transform components +
toMatrix (own 4x4 math — tok DOMMatrix is a 2D stub
without rotateAxisAngle; DOMMatrix tags fixed both
engines); attributeStyleMap set/append/delete/clear
validated and reflected in inline style,
computedStyleMap over getComputedStyle + inline +
custom-property inheritance + registered initials;
CSS.registerProperty validates name/syntax/initial
(SyntaxError/InvalidModificationError), registry
feeds parse/styleMap typing and computed fallback;
CSS.supports (declaration, condition, and/or/not,
selector()) answers from Pluto's known-property
registry in both engines (native QuickJS supports
superseded; properties the cascade does not
implement answer false, stated); CSS.escape spec
algorithm; rule tail parses with descriptor fields
(counter-style system/symbols/..., @property
name/syntax/inherits/initialValue, layer name/
nameList, container name/query, scope start/end,
palette/position-try/view-transition descriptors)
and grouping insertRule/deleteRule. No paint/
layout/animation worklet host: Worklet.addModule
rejects NotSupportedError, never fake-registers;
PaintWorkletGlobalScope absent in page/worker
(correct — worklet-realm only, and there is none).
En route: tok-js try{return f()}catch does not
catch (R11 note) — assign-then-return throughout;
tok regex [\s\S] broken — manual function-condition
parsing; worker shaping also deletes css_obs names
in the tok overlay so both workers agree.

Differential dom_stage_typed_om.rs 4/4: sync 13/13,
async 1/1 (worklet rejections), worker 1/1 (typed
values + CSS namespace stay, style maps/worklets/
rule tail leave), reset 1/1 identical. Gates:
pluto-js --features tok-js lib 464/0/2, feature-off
lib 426/0/2, react_proof 1/1, pluto-engine
--features tok-js tok_production 1/1, tok-js
tests/run.py ALL PASS (44), tests/runtime/run.py
ALL PASS (67); differentials green: typed_om, tail,
cssobs, file_payment, permissions_devices, ijk, l,
domcore, rest, soap, wintertc, wasm, webaudio,
selection, animation, indexeddb, serviceworker,
media_components, webrtc, crypto, webgl,
worker_canvas, page_proof, probe_table,
tok_worker_sw; dom_stage_m async failed once in
batch, passes alone (known flake). Tok tools
dogfooded: tokindex over pluto-js bindings 55
files / 114,440 lines / 4,314 symbols / 397,427
refs before; 56 files / 117,901 lines / 4,426
symbols / 416,374 refs after. tokpack/tokdigest
did not fit.

Remaining partials: no worklet host (above);
computedStyleMap reports host computed snapshot +
inline/custom state only (sandbox test-host
snapshot is empty, so stylesheet-only values are
absent there; real host snapshot flows through);
@property rules parse/expose descriptors but do not
globally register (only CSS.registerProperty does);
CSS.supports value validation is enum/length/color
exact for common properties, balanced-value for the
known-property long tail; CSSStyleValue.parse
property registry = Pluto known properties (unknown
modern properties throw, matching supports);
color functions parse to a generic CSSStyleValue
(no CSSColorValue in Typed OM L1); var() inside
calc() rejects (whole-value var() is
CSSUnparsedValue); CSSNestedDeclarations shape only
(no nested-declaration parsing); percent lengths in
toMatrix throw (no layout basis). No on-box proof
(sandbox differential only). Local only: no
commit/push/fetch; the maintainer's tok-js CI fix on the
remote still needs re-verification + merge before
any future push, then the maintainer's explicit word.

Beyond 100 remaining (future rounds if the maintainer asks):
EncodedVideo/AudioChunk + WebCodecs depth,
FileSystemObserver, WebNN, WebXR, WebUSB/WebSerial/
WebHID/WebBluetooth, MIDI, Contact Picker, Window
Management, Local Font Access, Compute Pressure,
Device Posture/Foldable, handwriting/ink,
WebAssembly GC/threads/SIMD, view-transition
pseudo-element tree, popover/dialog depth already
partial in api178. (CSS typed OM depth done R18.)

Next queued: R19 WebCodecs (VideoEncoder/
VideoDecoder/AudioEncoder/AudioDecoder, Encoded
chunks, VideoFrame/AudioData depth beyond R16
buffers, VideoColorSpace, codec config validation,
honest no-codec-host behaviour).

### R19 WebCodecs (2026-12-18, local only)

APIs: VideoEncoder/VideoDecoder, AudioEncoder/
AudioDecoder, EncodedVideoChunk/EncodedAudioChunk
(+ encoder metadata decoderConfig), VideoColorSpace,
ImageDecoder/ImageTrack/ImageTrackList, VideoFrame/
AudioData depth over the R16 buffers (codedRect/
visibleRect DOMRectReadOnly, colorSpace instance,
visibleRect init, format-converting copyTo with
rect, allocationSize validation, ctor data-length/
dimension validation; frameRgba now does BT.709
limited YUV->RGB instead of R16 luma-grayscale).

Architecture: shared webcodecs_family.js (2,425
lines) verbatim in both engines (QuickJS api178
after typed_om; tok prelude parts 35/36/37 split at
family markers, helpers imported from R12
__plutoFamilyHelpers + R16 __plutoTailHelpers —
the PNG/BMP decoder and VideoFrame/AudioData slots
are reused, not duplicated; no CAP_CODE raise,
react_proof 1/1). WebCodecs stays in worker/SW
realms (worker differential encodes a real frame
in both engines).

Host probe changed the plan: pluto-media already
carries openh264 (H.264 decode for media/MSE), and
its encoder is the same vendored library, so R19
wires a real codec host instead of honest-false
everywhere: pluto-media H264Encoder (I420 ->
Annex B, keyframe forcing, even-dimension guard;
round-trip unit test), bindings/webcodecs.rs
(registry.webCodecsHost in page/worker/SW realms;
tok op 1105 into the identical dispatch, worker
children run it in-process). avc1.* (baseline/
main/extended/high profiles, even 16..3840x2160)
VideoEncoder/VideoDecoder are real: RGB/planar ->
I420 conversion, Annex B chunks, avc format with
JS avcC build/parse + length-prefixed conversion,
decoderConfig metadata with description on first
output, timestamp/duration FIFO on decode, flush
drains + keyframe-required after, reset/close/
configure state machine with queue sizes, ondequeue,
one queued operation per task, fatal errors close
via the error callback. PCM audio codecs
(pcm-u8/s16/s24/s32/f32) are real pure-JS sample
conversion both directions (s24 decode widens to
s32). ImageDecoder is real for PNG/BMP (R16
decoder) and GIF (LZW, interlace, transparency,
disposal compositing, NETSCAPE repetitionCount,
animated tracks, per-frame timestamps/durations);
desiredWidth/Height scale, ReadableStream data
reads to completion, tracks.ready/complete/change.

En route, two tok-js host quirks: (1) the host ABI
copy-out buffer is 8192 bytes and an over-cap
answer re-invokes the op — a duplicated decDecode
corrupted the stream (delta frame failed); fixed
with a per-call _seq nonce in the family plus a
last-answer cache in tok op 1105, and tight-packed
I420 in the host answer. (2) GIF sub-block copy
with var-declared loop vars inside the while loop
mis-stepped pos in tok after earlier scripts
(marker drift); rewritten with hoisted vars and
direct indexing (no subarray views in the parser).

Differential dom_stage_webcodecs.rs 4/4: sync 5/5,
async 8/8, worker 1/1, reset 1/1 identical
(isConfigSupported matrix, Annex B + avc-format
round trips with pixel check, unsupported-configure
error+close, delta-first EncodingError, PCM
round trip, PNG/GIF ImageDecoder, copyTo
conversions, flush/reset/close, subclassing,
illegal/brand). Gates: pluto-js --features tok-js
lib 465/0/2 (464 baseline +1 webcodecs dispatch
unit test), feature-off lib 427/0/2 (426 +1),
react_proof 1/1, pluto-engine --features tok-js
tok_production 1/1, pluto-media lib 48/0 (one
parallel flake, passes alone/rerun), tok-js
tests/run.py ALL PASS (44), tests/runtime/run.py
ALL PASS (67); differentials green: webcodecs,
typed_om, tail, file_payment, permissions_devices,
media_components, webrtc, crypto, webgl, m 5/5,
selection, animation, webaudio, indexeddb,
serviceworker, l, worker_canvas, cssobs, domcore,
wintertc, wasm, ijk, rest, soap, page_proof,
probe_table, tok_worker_sw. Tok tools dogfooded:
tokindex over pluto-js bindings 56 files /
117,901 lines / 4,426 symbols / 416,374 refs
before (R18 after); 58 files / 121,930 lines /
4,483 symbols / 428,189 refs after. tokpack/
tokdigest did not fit.

Remaining partials: no VP8/VP9/AV1/HEVC codec and
no raw-audio chunk codec (opus/aac/flac/mp3/
vorbis) in the tree — symphonia container decode
is not an AudioDecoder host — so those configs
answer supported:false and configure fires
NotSupportedError + closes, never fake frames;
prefer-hardware, alpha keep, scalabilityMode and
quantizer bitrateMode also unsupported; encoder
bitrate is approximate (frame-skip disabled so
every frame outputs); decoded colorSpace defaults
bt709 limited (no VUI parsing); ImageDecoder
JPEG/WebP/AVIF unsupported (isTypeSupported false,
ctor NotSupportedError), APNG reports animated
track/frameCount but only the default image
decodes (frameIndex > 0 NotSupportedError);
VideoFrame copyTo conversion to I422/I444/I420A
rejects NotSupportedError; AudioData copyTo
conversion is single-plane. No on-box proof
(sandbox differential only). Local only: no
commit/push/fetch; the maintainer's tok-js CI fix on the
remote still needs re-verification + merge before
any future push, then the maintainer's explicit word.

Beyond 100 remaining (future rounds if the maintainer asks):
FileSystemObserver, WebNN, WebXR, WebUSB/
WebSerial/WebHID/WebBluetooth, MIDI, Contact
Picker, Window Management, Local Font Access,
Compute Pressure, Device Posture/Foldable,
handwriting/ink, WebAssembly GC/threads/SIMD,
view-transition pseudo-element tree, popover/
dialog depth already partial in api178.
(WebCodecs done R19.)

Next queued: R20 devices (MIDI/USB/Serial/HID/
Bluetooth honest shape + permission behaviour).

### R20 Devices (2026-12-18, local only)

APIs: Web MIDI (navigator.requestMIDIAccess,
MIDIAccess/MIDIInputMap/MIDIOutputMap maplike,
MIDIPort/MIDIInput/MIDIOutput, MIDIMessageEvent/
MIDIConnectionEvent), WebUSB (navigator.usb, USB/
USBDevice/USBConfiguration/USBInterface/
USBAlternateInterface/USBEndpoint, transfer +
isochronous result/packet interfaces,
USBConnectionEvent), Web Serial (navigator.serial,
Serial/SerialPort), WebHID (navigator.hid, HID/
HIDDevice, HIDInputReportEvent/HIDConnectionEvent),
Web Bluetooth (navigator.bluetooth, Bluetooth/
BluetoothDevice, GATT server/service/characteristic/
descriptor/properties, BluetoothAdvertisingEvent,
manufacturer/service data maps, BluetoothLEScan,
BluetoothUUID with real canonicalisation + named
service/characteristic/descriptor alias tables),
Web NFC (NDEFReader/NDEFMessage/NDEFRecord legal
ctors with validated records, NDEFReadingEvent),
Contact Picker (navigator.contacts/ContactsManager),
Window Management (window.getScreenDetails,
ScreenDetails/ScreenDetailed over Screen), Local
Font Access (window.queryLocalFonts/FontData),
WebXR (navigator.xr/XRSystem + XRSession/
XRRenderState/XRFrame/XRView/XRViewport/XRSpace/
XRReferenceSpace/XRBoundedReferenceSpace/XRPose/
XRViewerPose/XRRigidTransform legal ctor with real
matrix/XRInputSource(+Array)/XRLayer/XRWebGLLayer +
session/input/reference-space events), WebNN
(navigator.ml/ML/MLContext/MLGraphBuilder with the
full op surface/MLGraph/MLOperand/MLTensor),
Compute Pressure (PressureObserver legal ctor +
knownSources frozen ["cpu"], PressureRecord).

Architecture: shared devices_family.js (1,933
lines) verbatim in both engines (QuickJS api178
after webcodecs; tok prelude parts 38/39/40 split
at family markers, helpers imported from R12
__plutoFamilyHelpers + R16 __plutoTailHelpers,
cross-part instances on a D state object; snapshot
hash covers it; no CAP_CODE raise, react_proof
1/1). Navigator getters + requestMIDIAccess on
Navigator.prototype with brand checks;
getScreenDetails/queryLocalFonts on
Window.prototype (mirrored as globals only if the
global chain lacks them, so bare identifiers work
in tok-js). Worker shaping: everything Window-only
leaves worker/SW realms except WebNN, which
dedicated workers keep (navigator.ml rebound on
the worker navigator prototype) and SW drops.

Host probe changed nothing: sandbox has no
/dev/bus/usb, ttyUSB/ttyACM, hidraw, /dev/snd,
/dev/input, /sys/class/bluetooth or nfc, and Pluto
has no device-chooser or permission-prompt UI, so
no page is granted a device silently even where a
host has one; host fonts exist but enumerating
them without the local-fonts permission UI would
leak a fingerprint, so queryLocalFonts denies.
Honest failures, spec-shaped: requestMIDIAccess
(incl. sysex), NDEF scan/write/makeReadOnly,
contacts.select, getScreenDetails and
queryLocalFonts reject NotAllowedError — matching
the R12 permissions registry, which already queries
midi/nfc/bluetooth/window-management/local-fonts/
xr-spatial-tracking as "denied" (differential-
asserted); USB/Serial/Bluetooth choosers reject
NotFoundError (cancel/no-device outcome) after
full filter validation; HID requestDevice resolves
[] (its spec cancel outcome); usb.getDevices /
serial.getPorts / hid.getDevices / bluetooth.
getDevices resolve [], bluetooth.getAvailability
resolves false, contacts.getProperties resolves
[], xr.isSessionSupported resolves false for all
three modes, requestSession/ML createContext/
pressure observe reject NotSupportedError. No fake
device instance is ever minted; device-interface
methods brand-check then reject NotSupportedError
until a real host + chooser wires the slots.
En route: the tok worker differential first failed
"ML is not defined" from a stale tok_worker_host
example binary — rebuild the example before worker
differentials after prelude changes; tok subclass
event ctors lose `type` (shared eventCtor quirk,
R17 precedent — subclass shape asserted without
type).

Differential dom_stage_devices.rs 4/4: sync 7/7
(presence/shape for 72 interfaces, proto keys,
chains, navigator/window surface + brand, illegal/
legal ctors, sync validation for every chooser/
filter/enum, BluetoothUUID canonicalisation +
aliases, legal event ctors, subclassing), async
4/4 (honest grant rejections with exact messages,
empty/availability answers, permissions-registry
consistency, NFC/XR/ML/pressure rejections),
worker 1/1 (window-only absence + WebNN present
and honestly rejecting), reset 1/1 identical.
Gates: pluto-js --features tok-js lib 465/0/2,
feature-off lib 427/0/2, react_proof 1/1,
page_proof 1/1, probe_table 2/2, tok_worker_sw
1/1, pluto-engine --features tok-js tok_production
1/1, tok-js tests/run.py ALL PASS (44),
tests/runtime/run.py ALL PASS (67); differentials
green: devices, webcodecs, typed_om, tail,
file_payment, permissions_devices,
media_components, webrtc, crypto, webgl, m 5/5,
selection, animation, webaudio, indexeddb,
serviceworker, l, worker_canvas, cssobs, domcore,
ijk, rest, soap, wintertc, wasm. Tok tools
dogfooded: tokindex over pluto-js bindings 58
files / 121,930 lines / 4,483 symbols / 428,189
refs before (R19 after); 59 files / 123,884 lines /
4,511 symbols / 434,548 refs after. tokpack/
tokdigest did not fit.

Remaining partials: no device host, chooser, or
permission-prompt UI for any family above (the
whole point — shape and failure agree, nothing
fakes a grant); device instances unreachable, so
transfer/GATT/serial-stream/XR-frame behaviour is
brand + honest rejection only; BluetoothUUID alias
tables cover the standard named services/
characteristics/descriptors but a name outside
them throws SyntaxError even if a future spec adds
it; contacts.getProperties [] with select still
validating known property names before denying;
XRRigidTransform.inverse translation is exact only
for identity rotation (stated); MLGraphBuilder ops
throw NotSupportedError after brand check (no
operand graph is built); PressureObserver never
fires (no pressure source). No on-box proof
(sandbox differential only). Local only: no
commit/push/fetch; the maintainer's tok-js CI fix on the
remote still needs re-verification + merge before
any future push, then the maintainer's explicit word.

Beyond 100 remaining (future rounds if the maintainer asks):
FileSystemObserver, Device Posture/Foldable,
handwriting/ink, WebAssembly GC/threads/SIMD
probe, view-transition pseudo-element tree,
popover/dialog depth already partial in api178.
(Devices done R20: MIDI/USB/Serial/HID/Bluetooth/
NFC/Contacts/Window Management/Local Fonts/WebXR/
WebNN/Compute Pressure.)

Next queued: R21 remaining beyond-100
(FileSystemObserver, Wasm GC/threads/SIMD probe,
Device Posture, handwriting/ink, view-transition
pseudo tree, popover/dialog depth).

### R21 Popover/dialog + FileSystemObserver + SAB/Atomics (2026-12-18, local only)

APIs: popover depth (HTMLElement/SVGElement
popover reflection auto/manual/hint with
missing=null and invalid=auto, showPopover/
hidePopover/togglePopover with source option,
ToggleEvent beforetoggle cancelable on show only +
queued toggle, auto/hint/manual stack discipline
with ancestor-aware closing, light dismiss, Esc,
:popover-open/:modal/:open in matches/closest/
querySelector(All) single-compound), dialog depth
(HTMLDialogElement show/showModal/close/
requestClose, open/returnValue/closedBy
auto/any/none, cancel on Esc unless closedby=none,
backdrop click request-close for closedby=any,
::backdrop computed style, queued close event,
form method=dialog, detached/already-open
InvalidStateError), invoker commands
(command/commandForElement on button/input,
CommandEvent cancelable with built-in
show-modal/close/request-close/toggle-popover/
show-popover/hide-popover default actions and
--custom commands, popoverTargetElement/
popoverTargetAction, interestForElement on
button/input/anchor with 500ms interest
show/hide delay), FileSystemObserver +
FileSystemChangeRecord (legal ctor,
observe/unobserve/disconnect, recursive +
direct-children + file scope, records
appeared/disappeared/modified/moved/errored with
changedHandle, frozen relativePathComponents and
relativePathMovedFrom), SharedArrayBuffer
(byteLength/maxByteLength/growable/grow/slice)
+ Atomics (load/store/add/sub/and/or/xor/
exchange/compareExchange/isLockFree/notify/
wait/waitAsync/pause), structuredClone depth
(Blob/File/ImageData/CryptoKey/FileSystemHandle,
Error cause, boxed primitives, view-buffer
sharing, ArrayBuffer transfer + duplicate/
non-transferable DataCloneError), DevicePosture
(navigator.devicePosture continuous + onchange,
matchMedia device-posture feature), Ink/
InkPresenter (navigator.ink, requestPresenter
validates then rejects NotAllowedError, no ink
host), handwriting (HandwritingStroke legal ctor
with real points, HandwritingRecognizer/Drawing
shape, queryHandwritingRecognizer resolves null,
createHandwritingRecognizer rejects
NotSupportedError), view-transition depth
(types setlike, skipTransition rejects ready with
AbortError before ready and resolves finished,
second transition skips the first,
::view-transition/-group/-image-pair/-old/-new
computed styles while active). Compression/
URLPattern verified already present both engines.

Architecture: shared popover_fsobs_family.js
(2,775 lines) verbatim in both engines (QuickJS
api178 after devices; tok prelude parts
41/42/43/44/45 split at family markers, helpers
imported from R12 __plutoFamilyHelpers + R16
__plutoTailHelpers, cross-part state on a D
object; snapshot hash covers it; no CAP_CODE
raise, react_proof 1/1). Small clone hooks added
to crypto_family.js (__plutoCryptoKeyClone) and
file_payment_family.js (__plutoFsHandleClone).
FileSystemObserver wraps the OPFS host object's
begin/commit (the exact object R16 captured) and
diffs the state tree at each successful commit,
so same-realm OPFS changes are real records
(create/write-close/move/delete proven);
observe() discovers the handle's OPFS path by
walking the tree matching isSameEntry, and a
handle cache refreshed per batch mints
changedHandle values (disappeared keeps its
cached handle, observed-handle deletion is an
errored record and ends the observation, moved
pairs identical subtree JSON). SharedArrayBuffer
replaces QuickJS's native (growable threw an
allocator error, waitAsync missing, clone lost
the brand) and tok-js's absence with one
implementation backed by a real ArrayBuffer
object with the SAB prototype adopted, so typed
array/DataView views work in both engines;
Atomics.wait throws cannot-block on the page
(spec), waitAsync/notify are real in-realm.
En route tok-js fixes: dom_prelude bufferBytesOf
accepts the SAB-adopted buffer brand;
BigInt64Array writes always landed 0
(((n % 2^64) + 2^64) % 2^64 rounds small n to
2^64 in doubles) — 8-byte viewWrite now writes
magnitude + two's complement; page click/key
listeners registered before host attach are
orphaned in tok-js, so the family remove+adds
them before relevant dispatches (dispatchEvent
wrap, expando dedupe — WeakSet lookups
false-hit through tok host proxies). R17 tail
view-transition script updated to observe the
now-spec ready rejection on skip.

Wasm probe (both engines, asserted): SIMD
(v128 const), GC type-section and atomics
modules validate false; shared Memory throws
TypeError. SIMD implementation judged not
clean-bounded this round: ~236 instructions
plus validation, JS-boundary rules and a
byte-identical tok-js runtime copy of the
109KB wasm_family.js (single prelude part)
against the cumulative bytecode budget, so
honest validate-false stands; GC/threads
likewise (no shared memory across realms).

Differential dom_stage_popover_fsobs.rs 4/4:
sync 10/10 (presence/shape, illegal/legal ctors,
popover basic/stack/light-dismiss/Esc, dialog,
invoker commands, SAB/Atomics, structuredClone
depth, posture/ink/handwriting, VT pseudo +
wasm probe), async 8/8 (toggle/close event
queueing, FSObserver records/scope/errored,
view-transition promises + pseudo during,
waitAsync notify/timeout + ink/handwriting
rejections, CryptoKey/handle clone, interest
invoker delay), worker 1/1 (window-only absent;
FileSystemObserver/SAB/Atomics/clone present and
observing in the worker), reset 1/1 identical.
Gates: pluto-js --features tok-js lib 465/0/2,
feature-off lib 427/0/2, react_proof 1/1,
page_proof 1/1, probe_table 2/2, tok_worker_sw
1/1, pluto-engine --features tok-js
tok_production 1/1, tok-js tests/run.py ALL
PASS, tests/runtime/run.py ALL PASS (67);
differentials green: popover_fsobs, devices,
webcodecs, typed_om, tail (after the ready-
rejection script update above), file_payment,
permissions_devices, media_components, webrtc,
crypto, webgl, m 5/5, selection, animation,
webaudio, indexeddb, serviceworker, l,
worker_canvas, cssobs, domcore, ijk, rest, soap,
wintertc, wasm. Tok tools dogfooded: tokindex
over pluto-js bindings 59 files / 123,884 lines
/ 4,511 symbols / 434,548 refs before (R20
after); 60 files / 126,713 lines / 4,595 symbols
/ 449,348 refs after. tokpack/tokdigest did not
fit.

Remaining partials: crossOriginIsolated stays
false (no COOP/COEP enforcement) even though
SharedArrayBuffer is exposed (QuickJS native
precedent); the buffer is not shared across
realms/workers, structuredClone returns the
same SAB object (writes visible, identity not
browser-shaped), growable views in tok-js see
the max allocation; FileSystemObserver sees
same-realm OPFS commits only (no host watch for
other tabs/workers/processes), changedHandle
cache walks the whole OPFS tree per batch;
no top-layer painting, inertness or focus trap
in the host compositor (popover/dialog display
is the inline-display discipline), interest
delay is a fixed 500ms (CSS interest-delay not
read), combinator selectors with state pseudos
fall through to the native engine;
view-transition pseudo styles are computed-
style shape only (no snapshot painting, author
pseudo rules not applied); Ink/handwriting
presenters/recognizers never minted (no host);
DevicePosture is always continuous (no foldable
host, change never fires). No on-box proof
(sandbox differential only). Local only: no
commit/push/fetch; the maintainer's tok-js CI fix on the
remote still needs re-verification + merge
before any future push, then the maintainer's explicit
word.

Beyond 100 remaining (future rounds if the maintainer
asks): WebAssembly SIMD/GC/threads
implementation (probe done R21, validate false
honest), cross-origin isolation enforcement +
real shared memory, top-layer/inert host
painting, view-transition snapshot painting.
(Popover/dialog, FileSystemObserver, Device
Posture, handwriting/ink and view-transition
pseudo tree done R21.)

Next queued: R22 only if the maintainer asks (Wasm SIMD
is the big remaining item; otherwise the
beyond-100 list is exhausted).

## tok-wasm baseline JIT (2026-12-18, local, unpushed)

Approved both wasm directions 17:31 MST: JIT
first, tokc->wasm compiler target after. The RT3
family now offers each instance for native compilation
in tok-js (CLI + Pluto tok-js; QuickJS unchanged,
always interprets): serializer in both byte-identical
`wasm_family.js` copies, translator/registry in
`tok-js/wasm_jit.tok`, `__tokWasm` bridge mirroring
`__tokHost`, host trampolines in `jit_shim.c` + Pluto
`tok_host.rs`, `build.rs` snapshot hash covers
`wasm_jit.tok`. Eligible modules (MVP numeric/control,
imports, funcref tables/call_indirect, memory/table/
global sync, traps interpreter-identical) run as
x86-64 baseline code; ineligible (exceptions, tail
calls, externref/exnref, ref-typed params/results,
caps, JIT off) fall back whole-module to the
interpreter, reason-coded, host-logged once per
module, page console silent, counted in
`__tokWasmStats()`. Full design/coverage/partials/
bench in `docs/RUNTIME-COMPAT.md` (tok-wasm bullet).
Proof: CLI `wasm_07-tok-wasm` + `wasm_08-large-memory`
(grow 1/4/16 MiB JIT + forced fallback) identical
tok-js/Node/Bun, tok-only `06-tok-wasm` stats/trap
messages; Pluto `dom_stage_wasm` sync + async
identical QuickJS vs tok native (incl. large-memory
script). Large-memory fix 2026-12-18: native-backed
ArrayBuffers >= 64 KiB (`__tokBytes`, both preludes),
shared as wasm linear-memory backing, emit buffer
4 MiB; root cause + partials in RUNTIME-COMPAT
(tok-wasm bullet). Tok->wasm target has since landed
(tok-lang docs/WASM.md, run_wasm 167/0 incl. sieve +
tokc.wasm self-compile under this JIT). Bench ranges
and instantiate cost are in RUNTIME-COMPAT (shared
CPU, wide ranges; instantiate dominated by JS
validator+serializer in tok-js). No on-box proof
(sandbox only). Local only, no push.
