# Sandbox note

Through `7cbcff0` on sandbox `main`, from `4d0c8c5`. This is not a publish, and it does not say the full test suite or the build passed. `npm run typecheck` exists (`tsc --noEmit`). This repo does not record an error count of 56, so 56 is not a known baseline here.

## A reader can see

- An ambiguous installed-card name is asked, not chosen (`4d0c8c5`, `c931821`, `00b8081`). An explicit ambiguous lookup returns the question alone.
- Closing the reference panel returns focus to the reference control, not the table (`b648d81`).
- Quiet notes are prefixed `Noticed.` and `Suggested question.` (`85f2b58`). A notice and a suggestion are labeled as not applied (`5e1c96e`).
- A reply can say what was recorded for it, not why it was written (`547eed8`).
- Quiet observations can be paused without closing the conversation (`f208038`). The setting says a showing note goes away and skipped notes are not replayed.
- A closed AI setting, a guest link, and a missed answer use different sentences (`ec92e59`). After an attempt, the copy does not say nothing was sent (`b16254b`).
- A late speech event does not revive a stopped turn (`7b8777c`).
- A fallback model uses the same consent gate (`fa8c387`). A structured failure is retried as text only on the first answer (`df68146`).

## Tests and prototypes

`npm run test:accept` runs the files in `scripts/accept.mjs`. `scripts/acceptance.md` is the map: consent and fallback with stubbed models, synthetic references, fixture backups, and in-memory deck checks. It is not the rest of `npm test`, not a mounted browser session, not device audio, and not a deployment. This repo does not store a pass count for that command.

Also test-only or unwired:

- One invented reading fixture, used by two existing tests (`df7c709`).
- A local dock fixture at 390×844 and 1280×800 (`a91bce3`). It does not mount Solace and does not change layout.
- A failed fetch and a restart keep a synthetic local pile; a failed send is not replayed onto that pile (`ecc1d4b`). Not the mounted chat, not airplane mode, not a service worker.
- The check that a suggestion does not move the reading is a test (`8822b05`), not a new control.

`npm run baseline:table` (`71c1aca`, `scripts/table-shuffle-baseline.md`) measured in-memory deck work only. Nine samples, Node v22.23.3, Linux. Boot to a ready 78-card pile: median 1.40 ms (0.38–8.21). One `riffle_bridge` shuffle: median 8.45 ms (2.30–13.39). No page was opened. That is not the painted table, not Hold to Shuffle, and not Android.

The speech timing prototype (`7cbcff0`) is disabled unless `enabled` is exactly true, and speech and the session do not import it. It is not a voice fix. Before any integration, a non-finite count still needs a guard: only elapsed time is checked with `Number.isFinite`. `end` is a stage mark. It does not close the note, so later marks can still be recorded. This step does not change that.

## Not verified

- Mounted table or chat on a device.
- First-word audio.
- End-to-end latency.
- Android readiness.
