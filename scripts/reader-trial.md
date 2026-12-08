# Ten-minute reader trial

One reader, one sitting. This is a checklist, not an invitation. Do not use a real account, a saved reading, a journal, or a personal question. Do not attach a screenshot or an identifier.

Fill only these fields:

| Field | Write |
|---|---|
| Device | Kind and rough viewport only, such as `phone, about 390 wide`. No serial, account, or name. |
| Commit | The sandbox SHA you opened. |
| Started | Clock time. |
| Finished | Clock time. |

Use the invented two-card spread from `src/lib/solace/reading-fixture.ts`. It is not loaded by the app.

- Spread: Two harbors. Question, if a line is required: `Which harbor is on the table?`
- Near: Harbor, Paper Kit, deck 41, card 11. `A made-up harbor keeps a small boat at rest.`
- Far: Harbor, Glass Kit, deck 42, card 27. `A made-up glass shore is not the paper harbor.`

None of the four steps below have been run on a mounted table or a device.

## 1. Two cards

Lay Near, then Far. Look only.

Notice the order, which face is up, and that no third card appears.

Failure: a card is drawn, the order changes, a face flips, or a journal row appears.

## 2. Same title, two decks

Open the Paper Harbor and the Glass Harbor as a comparison, not a draw.

Notice both titles say Harbor, and the two sentences stay different. Closing the comparison puts focus back on the comparison control.

Failure: one Harbor stands in for both decks, or the table moves to match the comparison.

## 3. Voice, start then stop

Start speech on the invented question only, then stop it.

Notice the first audible word, then silence. Listening must not start again by itself. The two cards must stay as they were.

Failure: no first word, speech continues after stop, a stopped line opens a new turn, or the table changes.

## 4. Interruption, then reopen

Drop the connection or reload. Do not send a new line.

Notice Near and Far are still in that order and facing. A line that failed to send is not marked delivered and is not sent again when the connection returns.

Failure: the cards move, a reply is marked delivered that you did not get, or the failed line is sent again on its own.

## Dry run, already simulated

This row is not a step in the sitting.

`src/lib/solace/speech-lifecycle.test.ts` uses a fake synthesizer. It speaks `The old turn.`, stops, then delivers a late word boundary, end, and error. Those events do not finish or mark the stopped turn. A later fake line, `The new turn.`, can finish on its own. The rate recorded there is 1.1. No speaker played, so it did not observe a first audible word, a device, or the table.
