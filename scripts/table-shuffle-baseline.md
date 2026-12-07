# Table and shuffle baseline

Measured 2026-12-07T22:34:31.719Z by `npm run baseline:table`.

This is not a physical Android result. It is a Node v22.23.3 run on linux 6.12.8+ x64. Playwright Chromium 156.0.8078.4 was launched only to read its version. No page was opened, and no viewport was used. The numbers are not pass/fail limits.

## What was measured

A fresh in-memory deck of 78 synthetic ids (5001–5078), deck 64064. No account, journal, or saved reading.

9 samples. Each sample clears that memory, boots the deck, then runs one reader shuffle.

- Boot boundary: `bootPhysical` returns. The pile is ready and still has 78 cards. That return includes the system initial-preparation shuffle.
- Shuffle boundary: `applyPhysicalMotionShuffle` returns. The new operation is `motion_shuffle`, style `riffle_bridge`, seed 64, ratio 0.5, thickness 0.5. The pile still has 78 cards. Sample event counts were 32, 32, 32, 32, 32, 32, 32, 32, 32.

The painted table, the Hold to Shuffle control, and picture playback were not measured. A fresh visit to the local app would mint a sandbox guest, so this run did not open it.

## Results

| | Samples | Median | Range | First sample | Median of the later 8 |
|---|---:|---:|---:|---:|---:|
| Boot to a ready pile | 9 | 1.40 ms | 0.38 ms – 8.21 ms | 4.34 ms | 1.37 ms |
| One riffle_bridge shuffle | 9 | 8.45 ms | 2.30 ms – 13.39 ms | 8.45 ms | 8.47 ms |

The first sample is the cold call. The later median is only a warm comparison in the same process. Temporary directory for this machine was /tmp, and it was not used as a browser profile.
