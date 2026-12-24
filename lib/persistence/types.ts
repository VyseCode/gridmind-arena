import type { MineAction, MinesConfig, MinesState } from '../minesweeper/game';
import type { ChessConfig, ChessState } from '../chess/game';
import type { Aim, PaddleAction, PongConfig, PongRun, PongState, Side } from '../pong/game';
import type { Board, Config, Mark } from '../tic-tac-toe/game';
import type { TetrisAction, TetrisState } from '../tetris/game';
import type { Direction } from '../2048/game';
import type { DecisionReport } from '../2048/planning';

export type GameKind = 'tic-tac-toe' | '2048' | 'tetris' | 'pong' | 'chess' | 'minesweeper';
export type TicState = { board: Board; outcome: Mark | 'draw' | null };
export type TileState = { board: number[]; score: number; highestTile: number; outcome: 'game-over' | null };
export type GameState = TicState | TileState | TetrisState | PongState | ChessState | MinesState;
export type TileConfig = { mode: 'manual' | 'agent'; difficulty: 'easy' | 'medium' | 'hard'; model: string; maxTimeSeconds: number; strategy: 'adaptive' | 'classic'; extendedThinking?: boolean; playbackDelayMs?: number };
export type TetrisConfig = { mode: 'manual' | 'agent'; model: string; extendedThinking?: boolean; playbackDelayMs?: number };
export type GameConfig = Config | TileConfig | TetrisConfig | PongConfig | ChessConfig | MinesConfig;
// Preserve the complete payload returned by Ollama, including its thinking field when present.
export type ModelTrace = { request: Record<string, unknown>; response: Record<string, unknown> };
export type PongDecision = { side: Side; aim?: Aim; paddleAction?: PaddleAction; paddleY?: number; actor: 'ollama' | 'engine'; model: string; reason?: string; trace?: ModelTrace; decision?: DecisionReport };
export type MoveAction = {
  actor: 'human' | 'ollama' | 'engine';
  mineAction?: MineAction; risk?: number; uci?: string; pongRuns?: PongRun[]; pongDecisions?: PongDecision[]; index?: number; mark?: Mark; direction?: Direction; path?: TetrisAction[]; reason?: string; reasonSource?: 'model' | 'rules';
  model?: string; trace?: ModelTrace; decision?: DecisionReport; durationMs?: number; stepped?: boolean;
};
export type ModelStats = { model: string; moves: number; decisionTimeMs: number };
export type SessionStats = {
  moves: number; humanMoves: number; agentMoves: number; score?: number; peakScore?: number; peakTile?: number;
  revealed?: number; flags?: number; mineCount?: number; highestTile?: number; leftScore?: number; rightScore?: number; rallies?: number; longestRally?: number; lines?: number; level?: number; pieces?: number; peakLines?: number; outcome?: string | null; decisionTimeMs: number; timedOutMoves: number; models: ModelStats[];
};
export type GameSession = {
  _id: string; game: GameKind; config: GameConfig; initialState: GameState; state: GameState;
  status: 'active' | 'completed' | 'abandoned'; playback?: 'running' | 'paused'; createdAt: string; updatedAt: string; endedAt?: string;
  schemaVersion: number; appVersion: string; revision: number; activeSequences: number[]; stats: SessionStats; source: 'live' | 'legacy';
};
export type GameEvent = {
  _id: string; sessionId: string; sequence: number; kind: 'move' | 'undo' | 'settings' | 'playback'; createdAt: string;
  action?: MoveAction; count?: number; beforeConfig?: GameConfig; afterConfig?: GameConfig; paused?: boolean; beforeState: GameState; afterState: GameState;
  beforeStats: SessionStats; afterStats: SessionStats; gain?: number; undone?: boolean;
};
export type EventResult = { session: GameSession; event: GameEvent };
