import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyState, reduceEvent } from '../client/state.ts';

const closed = {
  type: 'closed',
  reason: 'Session ended',
  finalized: true,
  seconds: 5,
  inputTokens: 12,
  outputTokens: 3,
};

for (const mode of ['client', 'responses']) {
  for (const finalized of [true, false]) {
    test(`${mode} session ends with pending work (finalized=${finalized})`, () => {
      const activities = ['completed', 'failed', 'running'].map((status) => ({
        type: 'delegation',
        id: status,
        mode,
        status,
        detail: 'Catalog lookup',
      }));
      const before = [
        ...activities,
        { type: 'backend_text', id: 'running', text: 'Partial answer' },
        {
          type: 'tool',
          id: 'lookup',
          delegationId: 'running',
          name: 'search_catalog',
          arguments: {},
          result: {},
          status: 'completed',
        },
      ].reduce(reduceEvent, emptyState());
      const event = { ...closed, finalized, seconds: finalized ? 5 : null };
      const after = reduceEvent(before, event);

      assert.equal(after.activities.filter((a) => a.status === 'running').length, 0);
      assert.deepEqual(after.activities.slice(0, 2), before.activities.slice(0, 2));
      assert.equal(before.activities[2].status, 'running');
      assert.deepEqual(after.activities[2], { ...before.activities[2], status: 'interrupted' });
      assert.equal(after.final, finalized);
      assert.deepEqual(reduceEvent(after, event), after);
    });
  }
}

test('work may complete while the session is closing', () => {
  const work = { type: 'delegation', id: 'a', mode: 'client', status: 'running', detail: 'Searching' };
  const running = reduceEvent(emptyState(), work);
  const closing = reduceEvent(running, { type: 'closing', reason: 'Stop requested' });
  assert.equal(closing.activities[0].status, 'running');
  const done = reduceEvent(closing, { ...work, status: 'completed', detail: 'Found' });
  assert.equal(reduceEvent(done, closed).activities[0].status, 'completed');
});
