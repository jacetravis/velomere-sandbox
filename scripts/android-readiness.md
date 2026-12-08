# Android readiness

**Decision: hold.**

As of sandbox `b024095` (2026-12-08 00:32 UTC), this tree is not ready for an internal device evaluation to be called passed, and it is not ready for a standalone release. Checks #61–#69 contain no real Android run. Missing device evidence stays a hold. This note does not authorize a build, a signature, an install, or a distribution.

## What was checked

| Check | Commit | When (UTC) | What it is |
|---|---|---|---|
| #61 Focused acceptance command | `ac63afa` | 2026-12-07 21:03 | `npm run test:accept`. Stubbed consent, synthetic references, fixture backups, in-memory deck zones. No stored pass count. Not the full suite, not a browser, not a device. |
| #62 Invented reading | `df7c709` | 2026-12-07 21:34 | Test-only Two harbors fixture. Two cards named Harbor, different deck and id. Not provisioned in the app. |
| #63 Narrow and wide dock | `a91bce3` | 2026-12-07 22:05 | CSS fixture in desktop Chromium at 390×844 and 1280×800. Does not mount Solace. Not a device. |
| #64 Startup and shuffle | `71c1aca` | measured 2026-12-07 22:34 | Node in-memory deck only. Nine samples. Boot median 1.40 ms. One `riffle_bridge` median 8.45 ms. No page. Not a pass/fail limit. Not Android. |
| #65 Interrupted connection | `ecc1d4b` | 2026-12-07 23:02 | Synthetic local pile and a fake failed send. Not the mounted chat, airplane mode, a service worker, or a device. |
| #66 Timing prototype | `7cbcff0` | 2026-12-07 23:06 | Disabled and unwired. Not a voice fix. A non-finite count is still unguarded, and `end` does not close the note. |
| #67 Sandbox note | `6fad131` | 2026-12-07 23:31 | Docs. Does not record a typecheck error count of 56, and does not say the suite or the build passed. |
| #68 Rollback rehearsal | `830a12f` | 2026-12-08 00:01 | A docs commit was reverted in a disposable clone and was not pushed. Not an app rollback. |
| #69 Reader trial card | `b024095` | 2026-12-08 00:32 | Checklist only. Not sat on a device. |

## Do not treat these as the device result

- **Node deck baseline (#64).** `bootPhysical` and `applyPhysicalMotionShuffle` on synthetic ids. Not the painted table and not Hold to Shuffle.
- **CSS fixture (#63).** Styles and class names at two viewports. Not a mounted session and not a phone.
- **Mocked audio.** `speech-lifecycle` uses a fake synthesizer. It does not play a first audible word.
- **Required real-device tests.** None are recorded. #69 lists them and says they have not been run.

## Smallest next verification

One isolated device sitting, no real account, no personal text, no paid call, no screenshot. If a row cannot be done, mark it unavailable. Do not guess. These criteria are not yet run, and they are not timing limits from #64.

| Check | Pass | Fail |
|---|---|---|
| First clean launch to a usable Table | A fresh open shows a table a reader can use, with a reachable control, and no crash. | Blank table, crash, or the control needed to begin is off-screen. |
| Shuffle and restore | One reader shuffle changes the order. Reopen shows the same order and facing, with no extra card. | Order or facing is lost, or the deck shuffles without the reader action. |
| Interruption | After a dropped connection or reload, order and facing match what was written after setup. A failed send is not marked delivered and is not sent again. | Cards move, a reply is marked delivered that did not arrive, or the failed line sends itself. |
| First audible word and stop | Read Aloud, or autoplay only if it is already opt-in, speaks an app reply. The first word is audible, stop goes silent, and listening stays off. The table does not change. The typed line is not the spoken line. | No first word, speech continues after stop, a stopped line opens a turn, or the table changes. |
| Offline, permissions, privacy | Offline or a denied permission is visible. Prompts, journal text, and card text are not uploaded. No new telemetry. | A denial looks like a successful send, or content goes out on its own. |
| Normally signed install | Only if a build is authorized later: install by the normal signature path, with device protections left on. | Protections are turned off, or an unsigned package is treated as the product. |

A pass of that set would be an internal device evaluation, not a standalone release. A release would still need a separate decision after that evidence exists. This note does not start that sitting.
