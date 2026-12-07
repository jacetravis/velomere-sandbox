# Acceptance check

Run `npm run test:accept`. It runs the files in `scripts/accept.mjs` and nothing else.

This is a focused regression set. It is not the full `npm test` dossier, not a mounted browser session, not device audio, and not a deployment. A source-string assertion inside a file is not an end-to-end UI test.

| Category | Files | What they are |
|---|---|---|
| Consent and fallback | `src/lib/ai/consent.test.ts`, `src/lib/ai/boundary.test.ts`, `src/lib/solace/consent-ordinary.test.ts`, `src/lib/solace/model-post.test.ts`, `src/lib/solace/answer-failure.test.ts` | Consent gates, and the stubbed primary/fallback model path. No live provider. `answer-failure` also checks source text; that is not a mounted chat. |
| Read-only references | `src/lib/solace/reference-reading.test.ts`, `src/lib/solace/card-source.test.ts` | Synthetic reference actions and labels. They do not launch a browser. |
| Backup validation | `src/lib/backup/crypto.test.ts`, `src/lib/backup/restore-guard.test.ts`, `src/lib/backup/drive.test.ts`, `src/lib/journal/backup.test.ts`, `src/lib/journal/restore-plan.test.ts` | Fixture archives and plans. Drive uses an injected `fetchImpl`, not the network. |
| Physical table and deck | `src/lib/physical-deck/zone-invariant.test.ts`, `src/lib/physical-deck/state.test.ts`, `src/lib/physical-deck/membership.test.ts`, `src/lib/physical-deck/deck-size.test.ts` | In-memory order and zone checks. |

## Not this command

- The rest of `npm test`, including visual shuffle pictures and the long physical runtime file.
- `npm run test:reference-browser` and `src/lib/physical-deck/table-keys.test.ts`. Those open a browser.
- Device audio. `speech-lifecycle` uses a fake synthesizer and is not in this set. Real playback is manual.
- A live model, a real Drive account, production data, or a published deploy.
