import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MongoClient } from 'mongodb';

const base = process.env.GRIDMIND_TEST_URL;
const dbName = process.env.GRIDMIND_TEST_DB;
if (!base || !dbName || !/^gridmind_verify_[a-zA-Z0-9_]+$/.test(dbName)) {
  throw new Error('Set GRIDMIND_TEST_URL and GRIDMIND_TEST_DB (a dedicated gridmind_verify_* database).');
}
const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017');
await client.connect();
const db = client.db(dbName);
const ids = ['tic_' + randomUUID(), 'tiles_' + randomUUID(), 'tetris_' + randomUUID(), 'pong_' + randomUUID(), 'chess_' + randomUUID(), 'mines_' + randomUUID()];
async function post(path, body) {
  const response = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(response.status + ': ' + data.error);
  return data;
}
try {
  await post('/api/sessions', { id: ids[0], game: 'tic-tac-toe', config: {
    mode: 'agents', difficulty: 'hard', model: 'test-model', opponentModel: 'test-model', humanMark: 'X',
  } });
  const trace = { request: { prompt: 'test prompt' }, response: { thinking: 'Full returned thinking.', response: '{"cell":1}', done: true } };
  for (const [i, index] of [0,3,1,4,2].entries()) {
    const result = await post('/api/sessions/' + ids[0] + '/events', {
      kind: 'move', operationId: 'operation_' + i + '_' + ids[0], revision: i,
      action: { actor: 'ollama', index, model: 'test-model', durationMs: 50, trace },
    });
    if (i === 4) { assert.equal(result.session.status, 'completed'); assert.equal(result.session.stats.outcome, 'X'); }
  }
  const stored = await db.collection('events').findOne({ sessionId: ids[0], sequence: 1 });
  assert.equal(stored?.action.trace.response.thinking, trace.response.thinking);
  const undo = await post('/api/sessions/' + ids[0] + '/events', { kind: 'undo', operationId: 'undo_' + ids[0], revision: 5, count: 2 });
  assert.equal(undo.session.status, 'active');
  assert.equal(undo.session.stats.moves, 3);
  const blocked = await fetch(base + '/api/sessions/' + ids[0] + '/events', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'settings', operationId: 'blocked_' + ids[0], revision: 6,
      config: { mode: 'agents', difficulty: 'medium', model: 'test-model', opponentModel: 'test-model' } }),
  });
  assert.equal(blocked.status, 409);
  const paused = await post('/api/sessions/' + ids[0] + '/events', {
    kind: 'playback', operationId: 'pause_' + ids[0], revision: 6, paused: true,
  });
  assert.equal(paused.session.playback, 'paused');
  const changed = await post('/api/sessions/' + ids[0] + '/events', {
    kind: 'settings', operationId: 'settings_' + ids[0], revision: 7,
    config: { mode: 'agents', difficulty: 'medium', model: 'test-model', opponentModel: 'test-model', extendedThinking: true },
  });
  assert.equal(changed.session.config.extendedThinking, true);
  assert.equal(changed.session.stats.moves, 3);
  const resumed = await post('/api/sessions/' + ids[0] + '/events', {
    kind: 'playback', operationId: 'resume_' + ids[0], revision: 8, paused: false,
  });
  assert.equal(resumed.session.playback, 'running');
  await post('/api/sessions', { id: ids[1], game: '2048', board: [2,2,...Array(14).fill(0)], config: {
    mode: 'manual', difficulty: 'hard', model: 'test-model', strategy: 'adaptive', maxTimeSeconds: 60,
  } });
  const tile = await post('/api/sessions/' + ids[1] + '/events', {
    kind: 'move', operationId: 'move_' + ids[1], revision: 0, action: { actor: 'human', direction: 'left' },
  });
  assert.equal(tile.session.state.score, 4);
  assert.ok(await db.collection('sessions').findOne({ _id: ids[1] }), 'Server must use GRIDMIND_TEST_DB');
  await post('/api/sessions', { id: ids[2], game: 'tetris', seed: 1234, config: { mode: 'manual', model: 'test-model', extendedThinking: false } });
  const tetris = await post('/api/sessions/' + ids[2] + '/events', {
    kind: 'move', operationId: 'drop_' + ids[2], revision: 0, action: { actor: 'human', path: ['hard-drop'] },
  });
  assert.equal(tetris.session.stats.pieces, 1);
  assert.equal(tetris.session.state.seed, 1234);
  assert.ok(await db.collection('sessions').findOne({ _id: ids[2] }));
  const pongConfig = { mode: 'agents', model: 'test-model', opponentModel: 'test-model', difficulty: 'hard', targetScore: 5, extendedThinking: false, ballSpeed: 'slowest' };
  await post('/api/sessions', { id: ids[3], game: 'pong', seed: 1234, config: pongConfig });
  const court = await post('/api/sessions/' + ids[3] + '/events', {
    kind: 'move', operationId: 'court_' + ids[3], revision: 0, action: { actor: 'engine',
      pongRuns: [{ left: 240, right: 240, ticks: 60 }],
      pongDecisions: [{ side: 'left', aim: 'top', actor: 'ollama', model: 'test-model', trace }] },
  });
  assert.equal(court.session.state.tick, 60);
  assert.equal(court.session.state.ball.x, 400 - 7 * 15 * .125);
  assert.equal(court.session.stats.agentMoves, 1);
  assert.ok(await db.collection('sessions').findOne({ _id: ids[3] }));
  const chessConfig = { mode: 'human', model: 'test-model', opponentModel: 'test-model', difficulty: 'hard', humanColor: 'w', extendedThinking: false };
  await post('/api/sessions', { id: ids[4], game: 'chess', config: chessConfig });
  const chessMove = await post('/api/sessions/' + ids[4] + '/events', {
    kind: 'move', operationId: 'chess_move_' + ids[4], revision: 0, action: { actor: 'human', uci: 'e2e4' },
  });
  assert.equal(chessMove.session.stats.moves, 1);
  assert.ok(chessMove.session.state.fen.includes(' b '));
  const chessReply = await post('/api/sessions/' + ids[4] + '/events', {
    kind: 'move', operationId: 'chess_reply_' + ids[4], revision: 1, action: { actor: 'ollama', uci: 'e7e5', model: 'test-model', trace },
  });
  assert.equal(chessReply.session.stats.agentMoves, 1);
  assert.ok(await db.collection('sessions').findOne({ _id: ids[4] }));
  const minesConfig = { mode: 'human', difficulty: 'beginner', model: 'test-model', extendedThinking: false };
  await post('/api/sessions', { id: ids[5], game: 'minesweeper', seed: 1234, config: minesConfig });
  const mineMove = await post('/api/sessions/' + ids[5] + '/events', {
    kind: 'move', operationId: 'mine_move_' + ids[5], revision: 0, action: { actor: 'human', mineAction: { type: 'reveal', index: 40 } },
  });
  assert.equal(mineMove.session.state.cells[40], 0);
  assert.ok(mineMove.session.stats.revealed > 0);
  assert.ok(await db.collection('sessions').findOne({ _id: ids[5] }));
  console.log('MongoDB session, trace, completion, undo, live settings and all game checks passed.');
} finally {
  // Delete only the IDs generated by this process.
  await db.collection('events').deleteMany({ sessionId: { $in: ids } });
  await db.collection('sessions').deleteMany({ _id: { $in: ids } });
  await client.close();
}
