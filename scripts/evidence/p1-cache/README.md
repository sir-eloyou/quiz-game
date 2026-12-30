# Continue Playing with the browser cache enabled

Web source 786c507fc8cc4c25bbf331d64c5a8f31f677d99f. Harness 7374f3029993f0b708e32fafbaefc3fd8cfd7850, tree 6d0f432cbfd1b917dfa46a0bddb34011cf250308. No application changes.

|Path and order|Cold click ms|Normal click ms|Cold full ms|Normal full ms|
|---|---:|---:|---:|---:|
|PIN cold first|3225|1390|6080|2494|
|Verified cold first|2501|1740|4823|2782|
|Verified normal first|3158|1284|5410|2946|
|PIN normal first|2766|1723|4872|2743|
|Median|2962|1556.5|5141|2762.5|

All four pairs favored ordinary caching. Median observed transferred bytes during click-to-lobby fell from 135,204 to 16,256. The full return fell from 506,326 to 27,508 bytes. These are CDP loadingFinished counters before the endpoint, including concurrent background traffic. Hit counts are diagnostic events, not deduplicated requests. The previous routed Playwright experiment disabled caching, so its absolute times should not be used to justify a router change. The normal click path already downloads little. This trial did not isolate a further benefit from client navigation, so no replacement was built or integrated.

## Method

Follow the [browser setup](../p1-browser/README.md) with P1_CACHE=1, an empty synthetic fixture and no Playwright request interception. The Next production build and TypeScript passed. Browser DNS resolution is restricted to loopback. Use Chromium mobile emulation 390×844, WebGL off, 250 ms latency, 4/1 Mbps and a shared two-core quota. Four fresh single-browser contexts, one initial admission each. Each context uses both conditions on the same seat. Cold clears the HTTP cache before returning home but preserves session storage, authentication and the running browser. Home can warm shared assets before the click. Normal leaves the browser cache intact from the previous lobby visit. These are small paired observations, not p95 or physical-device tests.

Full starts before navigating from lobby to Home and includes server verification before Continue Playing appears. Click starts immediately before clicking the visible link. Both stop after Connected and Ready are visible and two animation frames pass. Every sample required a new own-seat state response at Home and again at the destination. All eight returns retained the correct student with no additional join. In each context a final negative case invalidated the synthetic seat token or revoked the linked identity after Home verification. All four destination requests were denied with no seat grid or second join. An initial fixture attempt violated the revoked-link check constraint and was excluded. The corrected run used a fresh cluster and was stopped afterward.

## Scope

The exact [prior TV test](https://github.com/sir-eloyou/quiz-game/blob/663b443/scripts/watch-recovery.browser.mjs) and watch page match this baseline byte for byte. The prior proof covered eight modes, pause, interruptions, reconnect, hidden answers and revocation. No rerun or new physical TV claim. Next gate is [device and projector validation](../p1-browser/classroom.md) with real cache behavior and ordinary school Wi-Fi, followed by sustained multiplayer endurance testing. No production traffic or writes.
