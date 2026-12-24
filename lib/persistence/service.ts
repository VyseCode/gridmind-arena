import 'server-only';
import packageInfo from '../../package.json';
import { collections } from './mongo';
import { boardFrom, emptyBoard, result, type Config, type Move } from '../tic-tac-toe/game';
import { applyMineAction, newMines, type MinesConfig, type MinesState } from '../minesweeper/game';
import { newChessState, applyChessMove, type ChessConfig, type ChessState } from '../chess/game';
import { BALL_SPEEDS, newPong, replayPong, type PongConfig, type PongState } from '../pong/game';
import { newTetris, replayPath, type TetrisState } from '../tetris/game';
import { slide, validDirections, DIRECTIONS } from '../2048/game';
import type { GameConfig, GameEvent, GameKind, GameSession, GameState, MoveAction, SessionStats, TicState, TileConfig, TileState, TetrisConfig } from './types';

export class StoreError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(id);
function validTileBoard(board: unknown): board is number[] {
  return Array.isArray(board) && board.length === 16 && board.every(v => Number.isSafeInteger(v) && (v === 0 || (v >= 2 && v <= 2**30 && Number.isInteger(Math.log2(v)))));
}
function validateConfig(game: GameKind, config: unknown): asserts config is GameConfig {
  if (!config || typeof config !== 'object') throw new StoreError('Invalid game configuration');
  const c = config as Record<string, unknown>;
  if (c.playbackDelayMs !== undefined && (!Number.isInteger(c.playbackDelayMs) || Number(c.playbackDelayMs) < 100 || Number(c.playbackDelayMs) > 5000)) throw new StoreError('Invalid playback speed');
  if (game === 'minesweeper') {
    if (!['human','agent'].includes(String(c.mode)) || !['beginner','intermediate','expert'].includes(String(c.difficulty)) ||
      typeof c.model !== 'string' || !c.model || c.model.length > 200 ||
      (c.extendedThinking !== undefined && typeof c.extendedThinking !== 'boolean') ||
      (c.pureLlm !== undefined && typeof c.pureLlm !== 'boolean')) throw new StoreError('Invalid Minesweeper configuration');
    return;
  }
  if (game === 'chess') {
    if (!['human','agents'].includes(String(c.mode)) || typeof c.model !== 'string' || !c.model || c.model.length > 200 ||
      typeof c.opponentModel !== 'string' || !c.opponentModel || c.opponentModel.length > 200 ||
      !['easy','medium','hard'].includes(String(c.difficulty)) ||
      (c.humanColor !== undefined && !['w','b'].includes(String(c.humanColor))) ||
      (c.extendedThinking !== undefined && typeof c.extendedThinking !== 'boolean')) throw new StoreError('Invalid Chess configuration');
    return;
  }
  if (game === 'pong') {
    if (!['human','agents'].includes(String(c.mode)) || typeof c.model !== 'string' || !c.model || c.model.length > 200 ||
      typeof c.opponentModel !== 'string' || !c.opponentModel || c.opponentModel.length > 200 ||
      !['easy','medium','hard'].includes(String(c.difficulty)) || ![3,5,7,11].includes(Number(c.targetScore)) ||
      (c.extendedThinking !== undefined && typeof c.extendedThinking !== 'boolean') ||
      (c.pureLlm !== undefined && typeof c.pureLlm !== 'boolean') ||
      (c.ballSpeed !== undefined && !BALL_SPEEDS.includes(c.ballSpeed as typeof BALL_SPEEDS[number]))) throw new StoreError('Invalid Pong configuration');
    return;
  }
  if (game === 'tetris') {
    if (!['manual','agent'].includes(String(c.mode)) || typeof c.model !== 'string' || !c.model || c.model.length > 200 || (c.extendedThinking !== undefined && typeof c.extendedThinking !== 'boolean')) throw new StoreError('Invalid Tetris configuration');
    return;
  }
  if ((c.extendedThinking !== undefined && typeof c.extendedThinking !== 'boolean') || !['easy','medium','hard'].includes(String(c.difficulty)) || typeof c.model !== 'string' || !c.model || c.model.length > 200) throw new StoreError('Invalid game configuration');
  if (game === 'tic-tac-toe') {
    if (!['human','agents'].includes(String(c.mode)) || typeof c.opponentModel !== 'string' || c.opponentModel.length > 200 ||
      (c.humanMark !== undefined && !['X','O'].includes(String(c.humanMark)))) throw new StoreError('Invalid Tic-tac-toe configuration');
  } else if (!['manual','agent'].includes(String(c.mode)) || !['adaptive','classic'].includes(String(c.strategy)) ||
    !Number.isInteger(c.maxTimeSeconds) || Number(c.maxTimeSeconds) < 10 || Number(c.maxTimeSeconds) > 180) throw new StoreError('Invalid 2048 configuration');
}
export function initialStats(game: GameKind, state: GameState): SessionStats {
  if (game === 'minesweeper') return { moves: 0, humanMoves: 0, agentMoves: 0, decisionTimeMs: 0, timedOutMoves: 0,
    models: [], revealed: 0, flags: 0, mineCount: (state as MinesState).mineCount, outcome: null };
  if (game === 'pong') return { moves: 0, humanMoves: 0, agentMoves: 0, decisionTimeMs: 0, timedOutMoves: 0, models: [],
    leftScore: 0, rightScore: 0, rallies: 0, longestRally: 0, outcome: null };
  if (game === 'tetris') return { moves: 0, humanMoves: 0, agentMoves: 0, decisionTimeMs: 0, timedOutMoves: 0, models: [], score: 0, peakScore: 0, lines: 0, peakLines: 0, level: 1, pieces: 0, outcome: null };
  return game === '2048' ? { moves: 0, humanMoves: 0, agentMoves: 0, decisionTimeMs: 0, timedOutMoves: 0, models: [], score: 0, peakScore: 0, peakTile: (state as TileState).highestTile, highestTile: (state as TileState).highestTile, outcome: (state as TileState).outcome }
    : { moves: 0, humanMoves: 0, agentMoves: 0, decisionTimeMs: 0, timedOutMoves: 0, models: [], outcome: (state as TicState).outcome };
}
export async function createSession(id: unknown, game: unknown, config: unknown, board?: unknown, source: 'live' | 'legacy' = 'live', date?: string, seed?: unknown) {
  if (!validId(id) || (game !== 'tic-tac-toe' && game !== '2048' && game !== 'tetris' && game !== 'pong' && game !== 'chess' && game !== 'minesweeper')) throw new StoreError('Invalid session');
  validateConfig(game, config);
  let state: GameState;
  if (game === 'minesweeper') {
    if (!Number.isInteger(seed) || Number(seed) < 0 || Number(seed) > 0xffffffff) throw new StoreError('Invalid Minesweeper seed');
    state = newMines(Number(seed), (config as MinesConfig).difficulty);
  } else if (game === 'chess') state = newChessState();
  else if (game === 'tic-tac-toe') state = { board: emptyBoard(), outcome: null };
  else if (game === 'pong') {
    if (!Number.isInteger(seed) || Number(seed) < 0 || Number(seed) > 0xffffffff) throw new StoreError('Invalid Pong seed');
    state = newPong(Number(seed));
  } else if (game === 'tetris') {
    if (!Number.isInteger(seed) || Number(seed) < 0 || Number(seed) > 0xffffffff) throw new StoreError('Invalid Tetris seed');
    state = newTetris(Number(seed));
  } else {
    if (!validTileBoard(board) || board.filter(Boolean).length !== 2 || !board.every(v => v === 0 || v === 2 || v === 4)) throw new StoreError('Invalid starting board');
    state = { board, score: 0, highestTile: Math.max(...board), outcome: null };
  }
  const now = date && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString() : new Date().toISOString();
  const session: GameSession = { _id: id, game, config, initialState: state, state, status: 'active', playback: 'running', createdAt: now, updatedAt: now,
    schemaVersion: 1, appVersion: packageInfo.version, revision: 0, activeSequences: [], stats: initialStats(game, state), source };
  const { sessions } = await collections();
  await sessions.updateOne({ _id: id }, { $setOnInsert: session }, { upsert: true });
  const saved = await sessions.findOne({ _id: id });
  if (!saved || saved.game !== game) throw new StoreError('Session ID conflict', 409);
  return saved;
}
function validateAction(input: unknown): MoveAction {
  if (!input || typeof input !== 'object') throw new StoreError('Invalid move');
  const a = input as MoveAction;
  if (!['human','ollama','engine'].includes(a.actor)) throw new StoreError('Invalid actor');
  if (a.reason !== undefined && (typeof a.reason !== 'string' || a.reason.length > 4000)) throw new StoreError('Invalid explanation');
  if (a.model !== undefined && (typeof a.model !== 'string' || a.model.length > 200)) throw new StoreError('Invalid model');
  if (a.trace && (typeof a.trace !== 'object' || !a.trace.request || !a.trace.response ||
    typeof a.trace.request !== 'object' || typeof a.trace.response !== 'object' ||
    JSON.stringify(a.trace).length > 4_000_000)) throw new StoreError('Invalid model trace');
  return a;
}
function applyMove(session: GameSession, action: MoveAction): { state: GameState; stats: SessionStats; gain?: number } {
  const stats = { ...session.stats, moves: session.stats.moves + 1,
    humanMoves: session.stats.humanMoves + Number(action.actor === 'human'),
    agentMoves: session.stats.agentMoves + Number(action.actor !== 'human') };
  if (action.actor !== 'human' && session.game !== 'pong') {
    const duration = action.decision?.elapsedMs ?? action.durationMs ?? (typeof action.trace?.response.total_duration === 'number' ? action.trace.response.total_duration / 1_000_000 : 0);
    action.durationMs = Number.isFinite(duration) ? Math.max(0, Math.round(duration)) : 0;
    stats.decisionTimeMs = (stats.decisionTimeMs ?? 0) + action.durationMs;
    stats.timedOutMoves = (stats.timedOutMoves ?? 0) + Number(!!action.decision?.timedOut || String(action.trace?.response.error ?? '').includes('timed out'));
    const model = action.actor === 'engine' ? 'Engine fallback' : action.model || 'Ollama';
    const models = (stats.models ?? []).map(m => ({ ...m }));
    const entry = models.find(m => m.model === model);
    if (entry) { entry.moves++; entry.decisionTimeMs += action.durationMs; }
    else models.push({ model, moves: 1, decisionTimeMs: action.durationMs });
    stats.models = models;
  }
  if (session.game === 'minesweeper') {
    const config = session.config as MinesConfig;
    if ((config.mode === 'human') !== (action.actor === 'human') || !action.mineAction) throw new StoreError('Invalid Minesweeper action');
    const next = applyMineAction(session.state as MinesState, action.mineAction);
    if (!next) throw new StoreError('Illegal Minesweeper action');
    Object.assign(stats, { revealed: next.revealed, flags: next.flags, mineCount: next.mineCount, outcome: next.outcome });
    return { state: next, stats };
  }
  if (session.game === 'chess') {
    const state = session.state as ChessState, config = session.config as ChessConfig;
    const turn = state.fen.split(' ')[1] as 'w' | 'b';
    const human = config.mode === 'human' && (config.humanColor ?? 'w') === turn;
    if (human !== (action.actor === 'human') || typeof action.uci !== 'string') throw new StoreError('Invalid Chess move');
    const next = applyChessMove(state, action.uci);
    if (!next) throw new StoreError('Illegal Chess move');
    stats.outcome = next.outcome;
    return { state: next, stats };
  }
  if (session.game === 'pong') {
    const config = session.config as PongConfig;
    if (!action.pongRuns || (!action.pongRuns.length && !action.pongDecisions?.length) || (config.mode === 'human' && action.actor !== 'human') ||
      (config.mode === 'agents' && action.actor === 'human')) throw new StoreError('Invalid Pong frame batch');
    const next = replayPong(session.state as PongState, action.pongRuns, config);
    if (!next) throw new StoreError('Invalid Pong frame batch');
    Object.assign(stats, { leftScore: next.leftScore, rightScore: next.rightScore, rallies: next.leftScore+next.rightScore,
      longestRally: Math.max(next.longestRally,next.rallyTicks), outcome: next.outcome });
    // Agent decisions are independent of frame batches and include both sides in AvA.
    stats.agentMoves = session.stats.agentMoves;
    if (action.pongDecisions) {
      if (!Array.isArray(action.pongDecisions) || action.pongDecisions.length > 40) throw new StoreError('Invalid Pong decisions');
      for (const d of action.pongDecisions) {
        if (!['left','right'].includes(d.side) ||
          (config.pureLlm ? d.actor !== 'ollama' || !(Number.isInteger(d.paddleY) && d.paddleY! >= 42 && d.paddleY! <= 438) && !['up','down','hold'].includes(d.paddleAction ?? '') : !['top','center','bottom'].includes(d.aim ?? '')) ||
          !['ollama','engine'].includes(d.actor) || typeof d.model !== 'string' || d.model.length > 200 ||
          (d.trace && JSON.stringify(d.trace).length > 4_000_000)) throw new StoreError('Invalid Pong decision');
        stats.agentMoves++;
        const ms = Math.max(0, Math.round(d.decision?.elapsedMs ?? 0));
        stats.decisionTimeMs = (stats.decisionTimeMs ?? 0) + ms;
        stats.timedOutMoves = (stats.timedOutMoves ?? 0) + Number(!!d.decision?.timedOut);
        const models = (stats.models ?? []).map(m => ({ ...m }));
        const model = d.actor === 'engine' ? 'Engine fallback' : d.model;
        const entry = models.find(m => m.model === model);
        if (entry) { entry.moves++; entry.decisionTimeMs += ms; }
        else models.push({ model, moves: 1, decisionTimeMs: ms });
        stats.models = models;
      }
    }
    return { state: next, stats };
  }
  if (session.game === 'tic-tac-toe') {
    const state = session.state as TicState, config = session.config as Config;
    const mark = stats.moves % 2 === 1 ? 'X' : 'O';
    const human = config.mode === 'human' && (config.humanMark ?? 'X') === mark;
    if (human !== (action.actor === 'human') || (action.mark && action.mark !== mark) ||
      !Number.isInteger(action.index) || action.index! < 0 || action.index! > 8 || state.board[action.index!] !== null) throw new StoreError('Illegal Tic-tac-toe move');
    const board = [...state.board]; board[action.index!] = mark;
    action.mark = mark;
    const outcome = result(board); stats.outcome = outcome;
    return { state: { board, outcome }, stats };
  }
  if (session.game === 'tetris') {
    const config = session.config as TetrisConfig;
    if ((config.mode === 'manual') !== (action.actor === 'human') || !action.path) throw new StoreError('Invalid Tetris placement');
    const next = replayPath(session.state as TetrisState, action.path);
    if (!next) throw new StoreError('Illegal Tetris placement');
    const before = session.state as TetrisState;
    Object.assign(stats, { score: next.score, peakScore: Math.max(stats.peakScore ?? 0, next.score),
      lines: next.lines, peakLines: Math.max(stats.peakLines ?? 0, next.lines), level: next.level, pieces: next.pieces, outcome: next.outcome });
    return { state: next, stats, gain: next.score - before.score };
  }
  const state = session.state as TileState, config = session.config as TileConfig;
  if ((config.mode === 'manual') !== (action.actor === 'human') || !action.direction || !DIRECTIONS.includes(action.direction)) throw new StoreError('Illegal 2048 move');
  const moved = slide(state.board, action.direction);
  if (!moved.changed) throw new StoreError('Direction does not move any tile');
  // Spawn on the server so the saved board and the displayed board always agree.
  const empty = moved.board.flatMap((v,i) => v === 0 ? [i] : []);
  if (empty.length) moved.board[empty[Math.floor(Math.random()*empty.length)]] = Math.random() < .9 ? 2 : 4;
  const score = state.score + moved.gain, highestTile = Math.max(...moved.board);
  const outcome = validDirections(moved.board).length ? null : 'game-over';
  Object.assign(stats, { score, peakScore: Math.max(stats.peakScore ?? 0, score), peakTile: Math.max(stats.peakTile ?? 0, highestTile), highestTile, outcome });
  return { state: { board: moved.board, score, highestTile, outcome }, stats, gain: moved.gain };
}
type Mutation = { kind: 'move'; action: unknown } | { kind: 'undo'; count: number }
  | { kind: 'settings'; config: unknown } | { kind: 'playback'; paused: boolean };
export async function mutateSession(id: string, operationId: unknown, revision: unknown, mutation: Mutation) {
  if (!validId(id) || !validId(operationId) || !Number.isInteger(revision) || Number(revision) < 0) throw new StoreError('Invalid operation');
  const { sessions, events } = await collections();
  const session = await sessions.findOne({ _id: id });
  if (!session) throw new StoreError('Session not found', 404);
  const eventId = id + ':' + operationId;
  const existing = await events.findOne({ _id: eventId });
  if (existing && session.revision >= existing.sequence) return { session, event: existing };
  if (session.revision !== revision) throw new StoreError('Session changed. Reload its history.', 409);
  if (session.status === 'abandoned') throw new StoreError('Session was abandoned', 409);
  let event: GameEvent;
  if (existing) event = existing;
  else {
    const base = { _id: eventId, sessionId: id, sequence: session.revision + 1, createdAt: new Date().toISOString(),
      beforeState: session.state, beforeStats: session.stats };
    if (mutation.kind === 'settings' || mutation.kind === 'playback') {
      const agentMode = session.game === 'tic-tac-toe' || session.game === 'pong' || session.game === 'chess' ? session.config.mode === 'agents' : session.config.mode === 'agent';
      if (!agentMode || session.status !== 'active') throw new StoreError('Live controls require an active autoplay session', 409);
    }
    if (mutation.kind === 'move') {
      if (session.status !== 'active') throw new StoreError('Game is complete', 409);
      const action = validateAction(mutation.action);
      if (session.playback === 'paused' && !((session.game === '2048' || session.game === 'minesweeper') && action.stepped === true)) throw new StoreError('Resume autoplay before moving', 409);
      const applied = applyMove(session, action);
      event = { ...base, kind: 'move', action, afterState: applied.state, afterStats: applied.stats, gain: applied.gain };
    } else if (mutation.kind === 'settings') {
      if (session.playback !== 'paused') throw new StoreError('Pause autoplay before changing settings', 409);
      validateConfig(session.game, mutation.config);
      if (session.game === 'minesweeper' && (mutation.config as MinesConfig).difficulty !== (session.config as MinesConfig).difficulty) throw new StoreError('Start a new game to change board size', 409);
      if (session.game === 'pong' && (mutation.config as PongConfig).targetScore !== (session.config as PongConfig).targetScore) throw new StoreError('Start a new game to change the winning score', 409);
      if (mutation.config.mode !== session.config.mode) throw new StoreError('Start a new game to change play mode', 409);
      event = { ...base, kind: 'settings', beforeConfig: session.config, afterConfig: mutation.config,
        afterState: session.state, afterStats: session.stats };
    } else if (mutation.kind === 'playback') {
      if (typeof mutation.paused !== 'boolean') throw new StoreError('Invalid playback state');
      event = { ...base, kind: 'playback', paused: mutation.paused, afterState: session.state, afterStats: session.stats };
    } else {
      if (!Number.isInteger(mutation.count) || mutation.count < 1 || mutation.count > session.activeSequences.length) throw new StoreError('Invalid undo count');
      const firstSequence = session.activeSequences[session.activeSequences.length - mutation.count];
      const first = await events.findOne({ sessionId: id, sequence: firstSequence, kind: 'move' });
      if (!first) throw new StoreError('Move history is unavailable', 409);
      event = { ...base, kind: 'undo', count: mutation.count, afterState: first.beforeState, afterStats: first.beforeStats };
    }
    try { await events.insertOne(event); }
    catch (error) {
      if ((error as { code?: number }).code === 11000) throw new StoreError('Concurrent session update. Retry the save.', 409);
      throw error;
    }
  }
  const activeSequences = event.kind === 'move' ? [...session.activeSequences, event.sequence]
    : event.kind === 'undo' ? session.activeSequences.slice(0, -event.count!) : session.activeSequences;
  // Keep the session's high score even when an undo lowers the current score.
  if (session.game === '2048') {
    event.afterStats.peakScore = Math.max(session.stats.peakScore ?? 0, event.afterStats.peakScore ?? 0);
    event.afterStats.peakTile = Math.max(session.stats.peakTile ?? 0, event.afterStats.peakTile ?? 0);
  }
  const completed = !!event.afterStats.outcome;
  if (session.game === '2048' && event.kind === 'undo') await events.updateOne({ _id: event._id }, { $set: { afterStats: event.afterStats } });
  const updated = await sessions.findOneAndUpdate({ _id: id, revision: session.revision, status: { $ne: 'abandoned' } }, {
    $set: { state: event.afterState, stats: event.afterStats, activeSequences, revision: event.sequence,
      status: completed ? 'completed' : 'active', updatedAt: event.createdAt,
      ...(event.kind === 'settings' ? { config: event.afterConfig! } : {}),
      ...(event.kind === 'playback' ? { playback: event.paused ? 'paused' : 'running' } : {}),
      ...(completed ? { endedAt: event.createdAt } : {}) },
    ...(!completed ? { $unset: { endedAt: '' } } : {}),
  }, { returnDocument: 'after' });
  if (!updated) throw new StoreError('Concurrent session update. Retry the save.', 409);
  return { session: updated, event };
}

export function legacyBoard(moves: Move[]) { return boardFrom(moves); }
