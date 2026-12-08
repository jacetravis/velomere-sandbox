# Ten-minute reader trial

One reader, one sitting. This is a checklist, not an invitation. Do not use a real account, a saved reading, a journal, or a personal question. Do not attach a screenshot or an identifier.

Fill only these fields:

| Field | Write |
|---|---|
| Device | Kind and rough viewport only, such as `phone, about 390 wide`. No serial, account, or name. |
| Commit | The sandbox SHA you opened. |
| Started | Clock time. |
| Finished | Clock time. |

Use the invented two-card spread from `src/lib/solace/reading-fixture.ts`. It is test-only and is not loaded by the app. Use it only if that pair has been provisioned in an isolated setup. If it has not, mark the row unavailable. Do not guess a stand-in from a real deck.

- Spread: Two harbors. Question, if a line is required: `Which harbor is on the table?`
- Near: Harbor, Paper Kit, deck 41, card 11. `A made-up harbor keeps a small boat at rest.`
- Far: Harbor, Glass Kit, deck 42, card 27. `A made-up glass shore is not the paper harbor.`

None of the four steps below have been run on a mounted table or a device. No paid call.

## 1. Two cards

Lay Near, then Far, only when the isolated setup already has that pair. Then look only.

Notice the order and facing you actually see after setup, and that no third card appears. Write that observation. Do not copy the fixture if the device shows something else. If the pair is not there, mark unavailable.

Failure: a card is drawn, the order changes, a face flips, or a journal row appears.

## 2. Same title, two decks

Open the Paper Harbor and the Glass Harbor as a comparison, not a draw.

Notice both titles say Harbor, and the two sentences stay different. Closing the comparison puts focus back on the comparison control.

Failure: one Harbor stands in for both decks, or the table moves to match the comparison.

## 3. Voice, start then stop

Do not treat the typed question as spoken. Use Read Aloud, or autoplay only when it is already opt-in, on an app reply. No paid call. If that control is not available, mark the row unavailable.

Notice the first audible word of that reply, then silence after stop. Listening must not start again by itself. The two cards must stay as they were.

Failure: no first word, speech continues after stop, a stopped line opens a new turn, or the table changes.

## 4. Interruption, then reopen

Drop the connection or reload. Do not send a new line.

Notice Near and Far are still in that order and facing. A line that failed to send is not marked delivered and is not sent again when the connection returns.

Failure: the cards move, a reply is marked delivered that you did not get, or the failed line is sent again on its own.

## Dry run, already simulated

This row is not a step in the sitting.

`src/lib/solace/speech-lifecycle.test.ts` uses a fake synthesizer. It speaks `The old turn.`, stops, then delivers a late word boundary, end, and error. Those events do not finish or mark the stopped turn. A later fake line, `The new turn.`, can finish on its own. The rate recorded there is 1.1. No speaker played, so it did not observe a first audible word, a device, or the table.
