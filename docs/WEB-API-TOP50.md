# Top 50 Web API interfaces — Pluto tok-js path

Erin 2026-12-18: go down MDN's interface list
(https://developer.mozilla.org/en-US/docs/Web/API#interfaces), fifty most
popular, do rounds of those — interfaces specifically (constructor
presence, prototype chain, instanceof, Symbol.toStringTag,
prototype-vs-instance members, subclassing), REST family complete first,
then SOAP, then remaining rounds.

## Method / sources

No public dataset ranks interfaces directly. Ranking maps usage evidence
to owning interfaces: Chrome UseCounter / Platform Status (share of page
loads using a feature: https://chromestatus.com/metrics/feature/popularity),
HTTP Archive / Web Almanac (https://almanac.httparchive.org/en/2024/javascript),
secondary counter readings (Workers >20% page loads, AudioContext ~5.4%).
Ubiquitous interfaces (Window, Document, Element, Node, EventTarget) have
no counter — structural rank. Chrome/lab-crawl bias undercounts
interaction-gated APIs. Ranks 1–15 robust; 30–50 a close pack. ECMAScript
built-ins (Promise, Map, JSON) excluded — not MDN Web API interfaces.

Status = Pluto tok-js path today (prelude `crates/pluto-js/tok/dom_prelude.js`,
host ops in `tok_host.rs`, engine builtins in `js.tok`, Rust backends).
full = differential-proven vs QuickJS; partial = works, shape/behaviour
gaps noted; stub = illegal ctor / instance-only; missing.

## Ranked 50 + audit

| # | Interface | Status | Lives | Gap / round |
|---|---|---|---|---|
| 1 | Window | full | dom_core_family.js | R3 done: Window ctor, window→Window.prototype→WindowProperties→EventTarget chain, instanceof, tag; addEventListener etc stay own props |
| 2 | Document | full | native protos + dom_core | R3 done: HTMLDocument intermediate, document instanceof HTMLDocument/Document/Node, location/defaultView identity |
| 3 | Element | full | native protos + dom_core | R3 done: chain/tag/descriptors differential; SVG-namespace elements stay Element, not HTMLElement |
| 4 | HTMLElement | full | native protos + CE shim | R3 done: distinct prototype inheriting Element, tag protos chain here, subclassing/custom elements differential |
| 5 | Node | full | native protos + dom_core | R3 done: CharacterData intermediate, Node constants ctor+proto, childNodes live NodeList |
| 6 | EventTarget | full | prelude + dom_core | R3 verified: subclassing, dispatch, descriptors differential |
| 7 | Event | full | prelude + dom_core accessors | R3 done: fields prototype accessors over hidden slot, own keys empty, tags/constants; field setters exist (internal dispatch) |
| 8 | CSSStyleDeclaration | full | css_obs_family.js | R4 done: illegal ctor, cssText parse/serialize (last-duplicate, !important priority, custom props keep case), length/item/index, named camelCase/cssFloat, computed readonly; snapshot key set, no pseudo |
| 9 | DOMTokenList | full | css_obs_family.js | R4 done: value get/set, add/remove/toggle(force)/replace-dedupe/supports (relList supported set), index/iterator, token validation errors |
| 10 | NodeList | full | dom_core_family.js | R3 done: illegal ctor, live childNodes SameObject, static querySelectorAll, item/forEach/entries/keys/values/iterator |
| 11 | HTMLCollection | full | host proxy + dom_core | R3 done: instanceof/tag, live children/getElementsBy*/document collections, namedItem/named props, HTMLFormControlsCollection |
| 12 | Navigator | full | dom_core_family.js | R3 done: illegal ctor adopting instance proto, instanceof/tag, proto members delegating |
| 13 | Location | full | dom_core_family.js | R3 done: illegal ctor, document.location === window.location, proto href/assign/replace/reload |
| 14 | History | full | dom_core_family.js | R3 done: illegal ctor both engines, instanceof/tag, length/state/pushState/replaceState differential |
| 15 | Storage | full | css_obs_family.js + host ops | R4 done: illegal ctor, named access both engines, key() ToUint32, quota QuotaExceededError identical chunked, opaque length 0 / ops SecurityError, storage event storageArea identity, navigator.storage StorageManager estimate/persisted/persist |
| 16 | console | full | worker_canvas_family.js | R5 done: 22 methods shared both engines (log/info/warn/error/debug/trace/assert/count/countReset/time/timeLog/timeEnd/dir/dirxml/table/group/groupCollapsed/groupEnd/clear/profile/profileEnd/timeStamp), Node-inspect-ish formatter + %s/%d/%i/%f/%o/%O/%c specifiers, [object console] tag; trace has no stack, clear/profile/timeStamp no-ops |
| 17 | URL | full | prelude+op1079 | R1 done: shape/subclass/toJSON differential; IDL lengths aligned not all spec-absolute |
| 18 | URLSearchParams | full | prelude | R1 done: has/delete value arg, set keeps position, brand throws |
| 19 | Response | full | prelude+fetch backend | R1 done: formData/bytes/bodyUsed/disturbed/clone, real Blob, status validation; multipart parse text-based (binary lossy) |
| 20 | Request | full | prelude+fetch backend | R1 done: full init fields, body reads, signal always present, disturbed-on-fetch/clone |
| 21 | Headers | full | prelude | R1 done: token/value validation, sorted iteration, getSetCookie individual; guard/forbidden-header modes unmodelled |
| 22 | XMLHttpRequest | full | prelude+fetch backend | R1+R2 done: all responseTypes incl. document, responseXML by final MIME (XML/+xml parses, text/html only for responseType=document, overrideMimeType honoured, identity cached), upload object+events, proto constants; sync XHR InvalidAccessError (house) |
| 23 | FormData | full | prelude | R1 done: File/Blob entries, forEach, multipart encode; multipart parse text-based |
| 24 | Blob | full | prelude | R1 done: parts stringify, DataView, MIME params kept, slice type default empty, stream() |
| 25 | File | full | prelude (FileProto<BlobProto) | R1 done: instanceof both engines, name required, proto getters |
| 26 | MouseEvent | full | prelude + dom_core | R3 done: UIEvent chain, proto accessors, getModifierState, subclassing |
| 27 | KeyboardEvent | full | prelude + dom_core | R3 done: proto accessors, DOM_KEY_LOCATION constants |
| 28 | PointerEvent | full | prelude + dom_core | R3 done: MouseEvent chain, proto accessors |
| 29 | CustomEvent | full | prelude + dom_core | R3 done: detail proto accessor, subclassing |
| 30 | IntersectionObserver | full | css_obs_family.js + native registry | R4 done: IntersectionObserverEntry illegal ctor/proto accessors, root/rootMargin/scrollMargin/thresholds normalized+frozen, callback this=observer |
| 31 | MutationObserver | full | css_obs_family.js + native registry | R4 done: MutationRecord illegal ctor/proto accessors, added/removedNodes NodeList, observe option validation, callback this=observer |
| 32 | ResizeObserver | full | css_obs_family.js + native registry | R4 done: ResizeObserverEntry/Size illegal ctors, contentRect DOMRectReadOnly, frozen box-size arrays, box enum validation, callback this=observer |
| 33 | Performance | full | css_obs_family.js | R4 done: illegal ctor, EventTarget chain, own timeline (mark/measure/getEntries*/clear*), navigation entry lifecycle fields, resource entries fetch/XHR only |
| 34 | PerformanceObserver | full | css_obs_family.js | R4 done: constructable, supportedEntryTypes frozen, entryTypes/type/buffered validation, disconnect/takeRecords, PerformanceObserverEntryList, callback this=observer |
| 35 | AbortController | full | prelude | R1 done: proto signal/abort, brand checks, subclassing |
| 36 | AbortSignal | full | prelude | R1 done: EventTarget chain both engines, timeout/any/throwIfAborted reason, illegal ctor |
| 37 | TextEncoder | full | prelude | R1 done: lone surrogate U+FFFD, encodeInto, brand checks |
| 38 | TextDecoder | full | prelude+op1080 | R1 done: DataView, proto encoding/fatal/ignoreBOM, invalid sequences |
| 39 | Worker | full | native + worker_canvas_family.js | R5 done: subclassable wrapper over native ctor, EventTarget chain, tag, postMessage options-object transfer + DataCloneError text normalized, terminate, onmessage/onmessageerror/onerror, ctor errors (cross-origin/type/scheme/blob) differential; nested Worker absent in worker realm; subclass event.target is the native worker object |
| 40 | WebSocket | full | prelude+op1082 | R1 done: binary ArrayBuffer/Blob, bufferedAmount, subprotocol validation, proto constants |
| 41 | MessageEvent | full | prelude + dom_core + worker_canvas_family.js | R3+R5 done: data/origin/lastEventId/source/ports proto accessors page and worker realm, initMessageEvent, brand throws, subclassing; QuickJS worker ctor init-dict/own-key leak fixed by family wrapper |
| 42 | MediaQueryList | full | css_obs_family.js | R4 done: illegal ctor, EventTarget chain, live matches/media/onchange, add/removeEventListener + legacy addListener, change fires on window resize; evaluator common features, screen==viewport, prefers-color-scheme light |
| 43 | DOMRect | full | css_obs_family.js | R4 verified/redone: DOMRect/DOMRectReadOnly/DOMRectList illegal/constructable shape, fromRect/toJSON, getBoundingClientRect/getClientRects real rects |
| 44 | DocumentFragment | full | native protos + dom_core | R3 done: chain/tag, children/childNodes/querySelectorAll collections |
| 45 | HTMLAnchorElement | full | tag protos + dom_core | R3 done: HTMLElement chain, href + URL components (protocol/host/pathname/…) |
| 46 | HTMLImageElement | full | tag protos + dom_core | R3 done: HTMLElement chain, src/alt/complete shape |
| 47 | HTMLInputElement | full | tag protos + dom_core | R3 done: HTMLElement chain, value/type/name/checked/form shape |
| 48 | HTMLFormElement | full | tag protos + dom_core | R3 done: HTMLElement chain, action resolved+setter, method/length, elements HTMLFormControlsCollection |
| 49 | HTMLCanvasElement | full | tag interfaces + worker_canvas_family.js | R5 done: width/height coercion + state reset, getContext('2d') identity/attrs (webgl et al null in test host both), toDataURL/toBlob PNG-only both (type/quality args ignored); no OffscreenCanvas/captureStream/transferControlToOffscreen |
| 50 | CanvasRenderingContext2D | full | worker_canvas_family.js over host canvas op | R5 done: illegal ctor, proto surface, paint/path/transform/text/image-data/gradient/pattern/Path2D differential incl. deterministic pixels; globalAlpha/composite/shadow/dash/filter/smoothing/pattern/conic are state-only (host has no raster op), TextMetrics fields beyond width are font-size-derived |

Near misses (51–65): Crypto/SubtleCrypto, IDBFactory,
ServiceWorkerContainer/Registration, CacheStorage, AudioContext,
DOMParser, Selection, Range, Screen, ShadowRoot, CustomElementRegistry,
FileReader, DataTransfer, HTMLMediaElement, Animation,
RTCPeerConnection. Several are in REST/SOAP scope anyway (FileReader,
DOMParser, Crypto) or already present (IDB, SW, Cache, Range, Selection).

## Rounds plan (Erin sequence)

- **R1 REST family complete**: fetch, Headers, Request, Response, URL,
  URLSearchParams, FormData, Blob, File, FileReader, AbortController,
  AbortSignal, XMLHttpRequest, WebSocket, EventSource,
  ReadableStream/WritableStream/TransformStream, TextEncoder,
  TextDecoder, atob/btoa, crypto.subtle digest/sign basics.
  Interface-shape + behaviour differential vs QuickJS; CSP/CORS in Rust.
- **R2 SOAP family**: DOMParser/XMLSerializer (text/xml, application/xml,
  +xml), XML document/element surface, namespaces, XPath basics if in
  QuickJS path, XHR responseXML; SOAP envelope build/parse round-trip.
- **R3 DOM core + events shape**: Window/Document/Node/Element/
  HTMLElement chain, NodeList/HTMLCollection, Navigator/Location/History
  ctors, event subclass shape, tag interfaces.
- **R4 CSSOM/storage/observers/performance**: CSSStyleDeclaration,
  DOMTokenList, Storage, Intersection/Mutation/ResizeObserver entries,
  Performance/PerformanceObserver, MediaQueryList, DOMRect.
- **R5 Worker/canvas/console remainder**: Worker, MessageEvent,
  HTMLCanvasElement, CanvasRenderingContext2D, console verify.

## Round log

### R1 REST family — 2026-12-18 (local, unpushed)

APIs: fetch, Headers, Request, Response, URL, URLSearchParams,
FormData, Blob, File, FileReader, AbortController, AbortSignal,
XMLHttpRequest (+XMLHttpRequestUpload), WebSocket, EventSource,
ReadableStream/WritableStream/TransformStream (+reader/writer/
strategies/TextEncoderStream/TextDecoderStream), TextEncoder,
TextDecoder, atob/btoa, Crypto/SubtleCrypto (getRandomValues,
randomUUID, digest, HMAC/ECDSA sign+verify, AES-GCM roundtrip).
Both engines fixed toward spec (tok prelude + QuickJS Rust
bindings + api178.js), not tok lowered to QuickJS.

Differential: new `crates/pluto-js/tests/dom_stage_rest.rs` —
sync 19/19 scripts, async 23/23 scripts, tok-only pins 1 test
(clean own-keys, BYOB TypeError, responseXML null). Covers ctor
name/length, prototype chain, instanceof, Symbol.toStringTag,
proto-vs-instance members, descriptors, illegal ctors,
subclassing, plus behaviour edges per family. Multipart/
form-data encode+parse implemented both engines (fixed boundary
`----plutoFormBoundary7MA4YWxkTrZu0gW`), replacing urlencoded
FormData bodies; bodyUsed/disturbed/clone semantics both engines.

Gates (sandbox, 2026-12-18): pluto-js --features tok-js lib
456/0/2 ignored, dom_stage_ijk 4/4, dom_stage_l 3/3,
dom_stage_rest 3/3, page_proof 1/1, probe_table 2/2,
tok_worker_sw 1/1; pluto-js (QuickJS) 418/0/2;
pluto-engine tok_production 1/1; tok-js build+tests ALL PASS.
Known failing in full tok-js gate, unrelated to R1 surface:
dom_stage_m 2/4 (WebGL getContext null in both engines in this
sandbox host, error-message mismatch only) and tok_deopt 0/1
(QuickJS deopt re-run Interrupted on 5s script budget).

Remaining partials: multipart parsing text-based both engines
(binary file bytes lossy); fetch(blob:) object URLs unread;
BYOB readers TypeError both; Headers guard/forbidden modes
unmodelled; QuickJS instance own-key leaks (tok cleaner);
subtle wrapKey/unwrapKey + AES-CTR gaps; tok BigInt64Array
values Number-backed (precision >2^53); ctor lengths
differential-aligned, not all WebIDL-absolute.

### R2 SOAP family — 2026-12-18 (local, unpushed)

APIs: DOMParser (text/xml, application/xml,
application/xhtml+xml, image/svg+xml, text/html),
XMLSerializer (serializeToString/serializeToStream),
XMLDocument/HTMLDocument, XML node surface (Element/Text/
Comment/CDATASection/ProcessingInstruction/Attr/
DocumentType/DocumentFragment prototypes chained on the
real Node/Element/Document prototypes), namespaces
(createElementNS, getElementsByTagNameNS,
namespaceURI/prefix/localName, set/get/remove/has
AttributeNS, NamedNodeMap NS methods),
document.implementation.createDocument/createDocumentType/
createHTMLDocument, XPath 1.0 subset (document.evaluate/
createExpression/createNSResolver, XPathEvaluator/
XPathExpression/XPathResult; axes, predicates, union,
core functions), XHR responseXML + responseType=document.
One implementation: `crates/pluto-js/src/bindings/
xml_family.js` runs verbatim in both engines (QuickJS via
api178.rs after api178.js; tok-js as prelude part 13),
touching the host DOM only through its public JS surface,
so SOAP envelopes built with document.createElementNS on
the HTML document serialize identically too. Old stubs in
api178.js and prelude part 10 removed.

Parser: namespace-aware well-formedness (undeclared
prefix, duplicate expanded attributes, mismatched tags,
bad char refs, `--` in comments, `]]>` in text all yield
a parsererror document in the Mozilla parsererror
namespace, never a throw). Entities: predefined, numeric
(dec/hex/astral), internal DTD entities incl.
markup-bearing replacement parsed as content, with a
100k-char expansion budget (billion-laughs bounded).
External entities and external DTD/parameter entities are
never fetched (XXE-safe: external entity reference is a
parsererror). Serializer synthesizes namespace
declarations (default + prefixed, xmlns="" undeclaration)
and escapes text/attribute/CDATA correctly.

Differential: new `crates/pluto-js/tests/dom_stage_soap.rs`
— sync 15/15 scripts, async 6/6 scripts. Covers ctor
name/length, prototype chain, instanceof, toStringTag,
illegal ctors, brand checks, subclassing DOMParser/
XMLSerializer, all five parse types, SOAP envelope
build (createDocument + createElementNS Header/Body/
payload) -> serialize -> parse round-trip -> extract via
getElementsByTagNameNS and XPath, host-document envelope
build, malformed/XXE/billion-laughs, XHR document/
responseXML/overrideMimeType/HTML rules, fetch text ->
DOMParser, SOAP POST echo.

Gates (sandbox, 2026-12-18): pluto-js --features tok-js
lib 456/0/2 ignored, dom_stage_ijk 4/4, dom_stage_l 3/3,
dom_stage_rest 3/3, dom_stage_soap 2/2, page_proof 1/1,
probe_table 2/2, tok_worker_sw 1/1; pluto-js (QuickJS)
418/0/2 (one record177 timing flake, green on rerun);
pluto-engine tok_production 1/1; tok-js tests ALL PASS.
Known failing, unchanged from R1: dom_stage_m 2/4 (WebGL
null message diff) and tok_deopt 0/1 (Interrupted).

Tok-js engine bugs found by probing (worked around in
xml_family.js, not fixed in js.tok this round):
`try { return f(); } catch` defeats the catch (assignment
pattern used); regex lazy quantifiers `[\s\S]*?` match
null (indexOf extraction used); String.prototype.substr
missing (slice used).

Remaining partials: XPath namespace axis unsupported
(SyntaxError); no XPath variables; XML innerHTML fragment
parse is strict-XML (spec) with a small selector engine
(tag/#id/.class/[attr]/descendant/child/comma — no
pseudo-classes); host-document createCDATASection returns
a text node (host DOM has no CDATA kind; XML documents
get real CDATA); getElementsByTagNameNS collections are
snapshot-per-access HTMLCollection-shaped, not live;
entity expansion budget 100k chars (legit huge-entity
docs parsererror); DOMParser/XMLSerializer page-realm
only (worker realms skip, per spec); HTML parse is
head/body/title extraction over the host detached tree,
not a full HTML5 tree builder.

### R3 DOM core + events shape — 2026-12-18 (local, unpushed)

APIs: Window, Document/HTMLDocument, Element,
HTMLElement, Node, EventTarget, Event/UIEvent/
MouseEvent/KeyboardEvent/PointerEvent/CustomEvent/
MessageEvent (+ long-tail *Event sampled), Navigator,
Location, History, NodeList, HTMLCollection/
HTMLFormControlsCollection/RadioNodeList,
DocumentFragment, HTMLAnchor/Image/Input/FormElement
(+ all HTML*Element tag protos), CharacterData/Text/
Comment, Attr, NamedNodeMap, DOMTokenList/DOMStringMap
(dataset/classList basics), SVGElement/MathMLElement
ctors. Native chain surgery both engines (HTMLElement/
CharacterData/HTMLDocument intermediates, distinct
Text/Comment, tag protos under HTMLElement, unknown
HTML tags HTMLElement, SVG-namespace plain Element);
one shared `crates/pluto-js/src/bindings/
dom_core_family.js` (QuickJS after xml_family.js, tok-js
prelude part 14, snapshot hash covers it) finishes shape
identically: illegal ctors, name/length, tags,
prototype.constructor, non-enumerable globals, WebIDL
member descriptors, Node/Event/Keyboard constants,
event fields as prototype accessors over a hidden
WeakMap slot (own keys empty, __pluto internals
non-enumerable), live SameObject childNodes NodeList /
children+document HTMLCollections, static
querySelectorAll NodeList, live NamedNodeMap with
adopted Attr identity, dataset proxy, classList proto
adoption. Also fixed en route: getAttributeNode family
(absent both), document.links et al (absent QuickJS),
form method/length + action setter/absent-action URL,
anchor URL components, classList length/item/forEach
(QuickJS), document.location/defaultView identity,
createAttribute (tok). tok-js Proxy instanceof
mis-walks chains, so proxy-backed interfaces carry a
correct Symbol.hasInstance in both engines.

Differential: new `crates/pluto-js/tests/
dom_stage_domcore.rs` — sync 15/15 scripts, async 2/2
scripts, reset-restores-shape 1 test. Covers ctor
name/length, prototype chains, instanceof matrix
(window/document/elements/svg/unknown/text/comment/
fragment/attr/collections), toStringTag, proto-vs-
instance members, descriptors, illegal ctors,
subclassing EventTarget/Event/CustomEvent/MouseEvent/
HTMLElement (custom elements + connectedCallback),
NodeList/HTMLCollection live-ness + item/namedItem/
forEach/iterator, dataset/classList, XML cross-check.

Gates (sandbox, 2026-12-18): pluto-js --features tok-js
lib 456/0/2 ignored, dom_stage_ijk 4/4, dom_stage_l 3/3,
dom_stage_rest 3/3, dom_stage_soap 2/2,
dom_stage_domcore 3/3, page_proof 1/1, probe_table 2/2,
tok_worker_sw 1/1; pluto-js (QuickJS) 418/0/2;
pluto-engine tok_production 1/1; tok-js tests ALL PASS.
Known failing, unchanged from R1/R2: dom_stage_m 2/4
(WebGL null message diff) and tok_deopt 0/1
(Interrupted).

Remaining partials: event field setters exist (internal
dispatch writes through them; page assignment to a
readonly field stores); window addEventListener/
removeEventListener/dispatchEvent and several
navigator/location/history/document members stay own
properties over delegating prototype accessors;
HTMLElement members also remain on Element.prototype
(SVG elements keep dataset/click/etc); SVG elements are
not instanceof SVGElement (wrapper proto is Element);
document.readyState starts loading in QuickJS vs
complete from the tok host; worker realms skip
dom_core_family.js (MessageEvent worker shape is R5);
HTMLCollection item/namedItem are trap-fresh functions
on host collections vs prototype methods on converted
ones.

### R4 CSSOM/storage/observers/performance — 2026-12-18 (local, unpushed)

APIs: CSSStyleDeclaration, DOMTokenList, Storage
(+ StorageManager, StorageEvent shape), Intersection/
Mutation/ResizeObserver (+ MutationRecord,
IntersectionObserverEntry, ResizeObserverEntry,
ResizeObserverSize), Performance, PerformanceObserver
(+ PerformanceEntry/Mark/Measure/ResourceTiming/
NavigationTiming, PerformanceObserverEntryList),
MediaQueryList (+ MediaQueryListEvent), DOMRect
(+ DOMRectReadOnly, DOMRectList); adjacent CSSStyleSheet/
StyleSheet/StyleSheetList, CSSRule family (style/condition/
media/supports/import/font-face/page/keyframes/keyframe/
namespace/charset), CSSRuleList, MediaList, Screen,
VisualViewport, ScreenOrientation. One implementation:
`crates/pluto-js/src/bindings/css_obs_family.js` (~4.2k
lines) runs verbatim in both engines (QuickJS via
api178.rs after dom_core_family.js; tok-js prelude part
15, snapshot hash covers it), adopting native prototypes/
instances where they exist and finishing shape identically:
illegal ctors, name/length, tags, prototype chains,
instanceof (Symbol.hasInstance for proxy-backed), WebIDL
member descriptors, brand errors
(`<Iface>.<member> called on incompatible receiver`),
subclassing constructable ctors (DOMRect, PerformanceMark,
PerformanceObserver, observers, CSSStyleSheet,
MediaQueryListEvent, StorageEvent).

Behaviour: style declaration parser/serializer shared by
inline/computed/rule styles (last duplicate wins,
!important split into priority, custom properties keep
case, bogus dropped; inline writes grammar-checked through
the native layer); token list over the attribute with
relList supported-token set; storage named-access Proxy in
both engines over captured native ops, quota and opaque-
origin shapes identical; observer callbacks converted to
real entry/record objects with `this === observer` (native
layers previously called with this === window — fixed in
observers.rs, dom_prelude.js, performance.js); performance
timeline owned by the family (entries as proto-accessor
objects, navigation lifecycle, fetch/XHR resource entries
— XHR reporting and streaming-fetch responseStatus added
natively); matchMedia JS evaluator (width/height/
orientation/aspect/resolution/hover/pointer/prefers-*/
range syntax) with change events on window resize
(renderer already dispatches resize after set_viewport;
listener registered lazily on first matchMedia so idle
realms carry no extra window listener, generation-guarded
across realm resets); sheet/rule parser with insert/delete/
replace/replaceSync (NotAllowedError on document sheets),
rule.style commits back to sheet text, adoptedStyleSheets
validation. En route: QuickJS dispatch_storage_event now
builds a real StorageEvent with storageArea; fetch
resource-report now() called with correct `this`;
tok storage descriptor trap no longer asks the backend for
prototype members (opaque-origin Proxy invariant throw);
snapshot-restored singleton closures capture functions,
not descriptor objects (visualViewport dispatchEvent).

Differential: new `crates/pluto-js/tests/
dom_stage_cssobs.rs` — sync 15/15 scripts, async 6/6,
host-step 4/4 (resize/intersection initial delivery),
plus custom tests: MQL change firing on set_viewport+
resize, cross-tab storage event dispatch, fetch+XHR
resource entries, reset-restores-shape, opaque-origin
storage. Deterministic only (now() shape/monotonic, no
raw values compared). Covers ctor shape/descriptors for
41 interfaces, illegal ctors, subclassing, instance
shape/identity, style/token/storage/performance/observer/
mql/rect/sheet/screen behaviour and brand errors.

Gates (sandbox, 2026-12-18): pluto-js --features tok-js
lib 456/0/2 ignored, dom_stage_ijk 4/4, dom_stage_l 3/3,
dom_stage_rest 3/3, dom_stage_soap 2/2,
dom_stage_domcore 3/3, dom_stage_cssobs 8/8, page_proof
1/1, probe_table 2/2, tok_worker_sw 1/1; pluto-js
(QuickJS) lib 418/0/2; pluto-engine --features tok-js
tok_production 1/1; tok-js tests ALL PASS. Known failing,
unchanged from R1–R3: dom_stage_m 2/4 (WebGL null message
diff) and tok_deopt 0/1 (Interrupted).

Remaining partials: computed style is a snapshot key set
with live values (no pseudo-element styles; grammar-
invalid values follow each native layer); media evaluator
covers common features over the window size only
(screen == viewport, prefers-color-scheme reports light,
change listener ordering vs page resize handlers is
registration order); resource entries from fetch/XHR
completions only (no subresource loads); worker realms
skip css_obs_family.js like dom_core (worker Performance
shape is R5); rule parser materialises one nesting level
and unknown at-rules as generic CSSRule; adopted-sheet
sync still rides the native `_text` backing; tok-js
subclassing keeps `this` over the returned instance, so
observer subclass observe() native state is the returned
instance's (shape/instanceof/props differential-proven).

### R5 Worker/canvas/console + worker-realm shape — 2026-12-18 (local, unpushed)

APIs: console (22 methods), Worker, MessageEvent/
ErrorEvent, HTMLCanvasElement, CanvasRenderingContext2D,
ImageData, CanvasGradient, CanvasPattern, TextMetrics,
Path2D, MessagePort, MessageChannel, BroadcastChannel,
DedicatedWorkerGlobalScope/WorkerGlobalScope (+
ServiceWorkerGlobalScope shape), WorkerNavigator,
WorkerLocation, worker-realm Performance/
PerformanceObserver/entry family. One implementation:
`crates/pluto-js/src/bindings/worker_canvas_family.js`
(~3.2k lines) runs verbatim in both engines (QuickJS via
api178.rs after css_obs_family.js in every realm; tok-js
prelude part 16, snapshot hash covers it; tok worker
overlay calls `__plutoWorkerCanvasApply` after deleting
page globals).

Behaviour: console replaced on the same object in both
engines over the captured native sink (one preformatted
string crosses verbatim): shared formatter
(`{ a: [ 1, 2 ]}`, quoted nested strings, -0/NaN/bigint/
symbol/Error/Date/RegExp/Map/Set/typed arrays, circular
and depth caps), format specifiers, count/time/group
indent/table/dir observables identical via console
capture. Worker gets a subclassable family wrapper over
the native ctor (tok-js subclassing keeps `this`, so the
wrapper delegates on `this` for subclasses), options-
object transfer normalization, DataCloneError text
normalized. MessagePort/MessageChannel/BroadcastChannel
are family-owned in both engines (native delivery timing
and own-key leaks diverged): microtask delivery,
queue-before-start, onmessage starts the port,
ArrayBuffer transfer detaches the sender. Canvas ctx
instances are adopted (native own methods/accessors
captured into a hidden slot, prototype swapped to the
family CanvasRenderingContext2D prototype, identity
preserved): full paint/path/state/transform/text/
image-data surface, colour validation via native
fillStyle round-trip on a scratch context (host owns the
parser), Path2D with SVG path parsing, isPointInPath/
isPointInStroke over recorded geometry, deterministic
pixels/dataURL identical from the shared test host.
Worker realm: scope chain DedicatedWorkerGlobalScope ->
WorkerGlobalScope -> EventTarget with globalThis
instanceof all three and [object
DedicatedWorkerGlobalScope] tag, WorkerNavigator/
WorkerLocation adoption, console/MessageEvent/
Performance shaped identically, page-only globals
(window/document/Worker/canvas element+ctx/TextMetrics)
absent, fetch/URL/Blob/File/URLSearchParams/
MessageChannel/MessagePort/BroadcastChannel/ImageData/
Path2D/CanvasGradient/CanvasPattern/importScripts
present. En route: tok prelude dispatch now builds
events with the global MessageEvent/ErrorEvent ctor
(instanceof identity), tok worker event source is self
like QuickJS, worker location origin falls back to the
creator origin for data: URLs, css_obs navigation entry
skips worker realms, dom_core event field getters get
WebIDL names, ImageData.data is a real
Uint8ClampedArray in both engines (tok-only pin updated).

Differential: new `crates/pluto-js/tests/
dom_stage_worker_canvas.rs` — sync 15/15 scripts, async
4/4 (port/broadcast delivery, toBlob PNG bytes, worker
echo), plus reset-restores-shape, worker-realm shape
(data: worker in both engines, shape string compared
verbatim, echo round-trip) and worker error/terminate
tests: 5/5 tests. Covers ctor name/length, prototype
chains, instanceof, toStringTag, descriptors, illegal
ctors, subclassing (Worker/MessageChannel/
BroadcastChannel/ImageData/MessageEvent), console
capture observables, canvas pixels, transfer detach.

Gates (sandbox, 2026-12-18): pluto-js --features tok-js
lib 456/0/2 ignored, dom_stage_ijk 4/4, dom_stage_l 3/3,
dom_stage_rest 3/3, dom_stage_soap 2/2,
dom_stage_domcore 3/3, dom_stage_cssobs 8/8,
dom_stage_worker_canvas 5/5, page_proof 1/1,
probe_table 2/2, tok_worker_sw 1/1; pluto-js (QuickJS)
lib 418/0/2; pluto-engine --features tok-js
tok_production 1/1; tok-js tests ALL PASS. Known
failing, unchanged from R1–R4: dom_stage_m 2/4 (WebGL
getContext null in both engines, error-message mismatch
only) and tok_deopt 0/1 (Interrupted).

Tok-js engine gaps worked around in the family, not fixed
in js.tok this round: Number.prototype.toFixed and
Math.hypot missing; instanceof mis-walks builtin kinds
(typed array instanceof Error, RegExp instanceof Date —
formatter uses toString tags); subclassing keeps `this`
over the returned instance (family ctors slot `this`).

Remaining partials: canvas globalAlpha/
globalCompositeOperation/shadow*/lineDash rendering/
filter/imageSmoothing/pattern fill/conic gradient are
state-only (host CanvasCall has no raster op for them;
values validate/store/read back identically);
TextMetrics fields beyond width are font-size-derived
approximations; isPointInStroke is segment-distance, not
raster; toDataURL/toBlob always PNG (type/quality
ignored); no OffscreenCanvas/captureStream/
transferControlToOffscreen; SVG arc commands approximate
as line-to-endpoint, S/T reflected approximately;
console.trace emits no stack and clear/profile/
profileEnd/timeStamp are no-ops; BroadcastChannel is
same-realm only (no cross-tab/worker delivery); nested
Worker absent; dedicated-worker Headers/Request/Response
absent in both engines (QuickJS worker realm has no
native fetch bindings; fetch itself present; service
workers keep them tok-side for the SW overlay); Worker
subclass event.target is the native worker object, not
the subclass instance.

### Top-50 complete check — 2026-12-18

All 50 ranks are now `full` (differential-proven vs
QuickJS) after R1–R5. No rank remains partial/stub/
missing. Per-interface partials inside otherwise-full
ranks are listed in the table Gap column and each round
log's Remaining partials; they are behaviour edges
(state-only canvas raster state, text-based multipart,
worker Headers/Request/Response absence, etc.), not
missing interface shape. Everything is local/unpushed.

### RT2 WinterTC tail — 2026-12-18 (local, unpushed)

Not a top-50 rank round: the ECMA-429 tail from
RUNTIME-COMPAT.md (Erin Node/Deno/Bun/React/WinterTC
programme, RT1 was the CLI host layer). One shared
family `wintertc_family.js` (prelude part 17 / api178.rs)
in both engines: URLPattern, CompressionStream/
DecompressionStream (pure-JS codec), BYOB trio (real for
JS byte streams, host streams TypeError — supersedes the
R1 "BYOB readers TypeError both" partial for JS sources),
onunhandledrejection/onrejectionhandled +
PromiseRejectionEvent firing, DOMException instanceof
Error, reportError/onerror semantics. Differential:
`dom_stage_wintertc.rs` sync 11/11 + async 15/15 scripts,
error-count pins, worker-realm identical. Gates and
partials in RUNTIME-COMPAT.md RT2 entry. Pluto WinterTC
now 43/43 interfaces + 19/25 globals; WebAssembly (RT3)
is the only hole.
