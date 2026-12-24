import type { Board, Config, Mark } from '../tic-tac-toe/game';
import type { Direction } from '../2048/game';
import type { DecisionReport } from '../2048/planning';

export type GameKind = 'tic-tac-toe' | '2048';
export type TicState = { board: Board; outcome: Mark | 'draw' | null };
export type TileState = { board: number[]; score: number; highestTile: number; outcome: 'game-over' | null };
export type GameState = TicState | TileState;
export type TileConfig = { mode: 'manual' | 'agent'; difficulty: 'easy' | 'medium' | 'hard'; model: string; maxTimeSeconds: number; strategy: 'adaptive' | 'classic'; extendedThinking?: boolean };
export type GameConfig = Config | TileConfig;
// Preserve the complete payload returned by Ollama, including its thinking field when present.
export type ModelTrace = { request: Record<string, unknown>; response: Record<string, unknown> };
export type MoveAction = {
  actor: 'human' | 'ollama' | 'engine';
  index?: number; mark?: Mark; direction?: Direction; reason?: string; reasonSource?: 'model' | 'rules';
  model?: string; trace?: ModelTrace; decision?: DecisionReport; durationMs?: number;
};
export type ModelStats = { model: string; moves: number; decisionTimeMs: number };
export type SessionStats = {
  moves: number; humanMoves: number; agentMoves: number; score?: number; peakScore?: number; peakTile?: number;
  highestTile?: number; outcome?: string | null; decisionTimeMs: number; timedOutMoves: number; models: ModelStats[];
};
export type GameSession = {
  _id: string; game: GameKind; config: GameConfig; initialState: GameState; state: GameState;
  status: 'active' | 'completed' | 'abandoned'; createdAt: string; updatedAt: string; endedAt?: string;
  schemaVersion: number; appVersion: string; revision: number; activeSequences: number[]; stats: SessionStats; source: 'live' | 'legacy';
};
export type GameEvent = {
  _id: string; sessionId: string; sequence: number; kind: 'move' | 'undo'; createdAt: string;
  action?: MoveAction; count?: number; beforeState: GameState; afterState: GameState;
  beforeStats: SessionStats; afterStats: SessionStats; gain?: number; undone?: boolean;
};
export type EventResult = { session: GameSession; event: GameEvent };
