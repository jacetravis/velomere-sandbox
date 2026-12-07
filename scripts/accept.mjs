import { spawnSync } from "node:child_process";

/** Focused files. The coverage map is scripts/acceptance.md. */
const files = [
  "src/lib/ai/consent.test.ts",
  "src/lib/ai/boundary.test.ts",
  "src/lib/solace/consent-ordinary.test.ts",
  "src/lib/solace/model-post.test.ts",
  "src/lib/solace/answer-failure.test.ts",
  "src/lib/solace/reference-reading.test.ts",
  "src/lib/solace/card-source.test.ts",
  "src/lib/backup/crypto.test.ts",
  "src/lib/backup/restore-guard.test.ts",
  "src/lib/backup/drive.test.ts",
  "src/lib/journal/backup.test.ts",
  "src/lib/journal/restore-plan.test.ts",
  "src/lib/physical-deck/zone-invariant.test.ts",
  "src/lib/physical-deck/state.test.ts",
  "src/lib/physical-deck/membership.test.ts",
  "src/lib/physical-deck/deck-size.test.ts",
];

const result = spawnSync(
  process.execPath,
  ["--experimental-strip-types", "--import", "./scripts/register-physical-tests.mjs", "--test", ...files],
  { stdio: "inherit" },
);

process.exit(result.status ?? 1);
