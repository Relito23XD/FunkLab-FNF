import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("shortcut journal bounds history, restores redo, drops future edits and resets on project open", async () => {
  const window: any = { addEventListener() {} };
  runInNewContext(
    readFileSync(new URL("../../shortcuts.js", import.meta.url), "utf8"),
    { window, queueMicrotask },
  );
  let value = 0;
  const journal = window.FunkLabShortcuts.journal({
    read: () => (value === null ? null : { value }),
    write: (state: { value: number }) => {
      value = state.value;
      journal.queue();
    },
    key: JSON.stringify,
    limit: 3,
  });
  journal.record();
  for (value = 1; value <= 3; value++) journal.record();
  value = 3;
  assert.equal(journal.move(-1), true);
  assert.equal(value, 2);
  await Promise.resolve(); // queued renders must not insert a new history state
  assert.equal(journal.move(1), true);
  assert.equal(value, 3);
  assert.equal(journal.move(-1), true);
  assert.equal(value, 2);
  assert.equal(journal.move(-1), true);
  assert.equal(value, 1);
  assert.equal(journal.move(-1), false); // oldest entry was evicted
  value = 9;
  journal.record();
  assert.equal(journal.move(1), false);
  journal.reset();
  assert.equal(journal.move(-1), false);
  value = 10;
  journal.queue();
  journal.queue();
  await Promise.resolve();
  assert.equal(journal.move(-1), true);
  assert.equal(value, 9);
  assert.equal(journal.move(-1), false); // one state for two scheduled render hooks
});
