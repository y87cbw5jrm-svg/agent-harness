import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness, OWNER } from '../src/harness.js';
import { workspace } from './helpers.js';

test('the event log is append-only', () => {
  const { h } = workspace();
  const n = h.store.eventCount();
  assert.ok(n >= 5);
  assert.throws(() => h.store.db.prepare('DELETE FROM events').run(), /append-only/);
  assert.throws(() => h.store.db.prepare("UPDATE events SET type = 'x'").run(), /append-only/);
  assert.equal(h.store.eventCount(), n);
});

test('a failed change leaves nothing behind', () => {
  const { h } = workspace();
  const before = h.store.eventCount();
  assert.throws(() => h.store.tx(() => { h.log(OWNER, 'test.event', 'x', {}); throw new Error('boom'); }), /boom/);
  assert.equal(h.store.eventCount(), before);
});

test('two processes can share one workspace file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-'));
  const file = path.join(dir, 'harness.db');
  try {
    const { h: owner } = workspace({ path: file });
    const agent = new Harness({ path: file });
    const r = agent.meeting.open('ana', { question: 'Shared?' });
    assert.equal(owner.meeting.get(r.id).question, 'Shared?');
    agent.close();
    owner.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
