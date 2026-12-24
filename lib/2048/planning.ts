import { slide, validDirections, type TileBoard, type TileDifficulty } from './game.ts';

export type Pressure = 'calm' | 'elevated' | 'critical';
export type DecisionReport = {
  pressure: Pressure | 'classic' | 'tetris' | 'pong' | 'minesweeper';
  budgetMs: number;
  elapsedMs: number;
  depth: number;
  nodes: number;
  timedOut: boolean;
  modelThinking: boolean;
  extendedThinking?: boolean;
};
export type AgentStrategy = 'adaptive' | 'classic';
export const DEFAULT_MAX_SECONDS = 60;
export const CLASSIC_BUDGET_MS = 120000;
export function assessPosition(board: TileBoard): { pressure: Pressure; description: string } {
  const empty = board.filter(v => !v).length;
  const legal = validDirections(board);
  if (!legal.length) return { pressure: 'critical', description: 'No legal moves remain.' };
  let safestRisk = 1;
  for (const direction of legal) {
    const next = slide(board, direction).board;
    const open = next.flatMap((v,i) => v === 0 ? [i] : []);
    let risk = 0;
    for (const i of open) for (const [tile, probability] of [[2,.9],[4,.1]]) {
      const spawned = [...next]; spawned[i] = tile;
      if (!validDirections(spawned).length) risk += probability / open.length;
    }
    safestRisk = Math.min(safestRisk, risk);
  }
  if (empty <= 3 || legal.length === 1 || safestRisk >= .2) {
    return { pressure: 'critical', description: `${empty} empty cells · ${legal.length} legal moves · limited recovery space` };
  }
  if (empty <= 7 || legal.length === 2 || safestRisk > 0 || (empty <= 9 && Math.max(...board) >= 512)) {
    return { pressure: 'elevated', description: `${empty} empty cells · fewer safe options` };
  }
  return { pressure: 'calm', description: `${empty} empty cells · room to maneuver` };
}
export function decisionBudget(pressure: Pressure, maxSeconds: number): number {
  const max = Math.max(10, Math.min(180, maxSeconds)) * 1000;
  return Math.min(max, Math.max(3000, Math.round(max * ({ calm: .25, elevated: .55, critical: 1 }[pressure]))));
}
export function searchLimits(pressure: Pressure, difficulty: TileDifficulty, budgetMs: number) {
  const level = { calm: 0, elevated: 1, critical: 2 }[pressure];
  const base = { easy: 1, medium: 2, hard: 2 }[difficulty];
  const depth = difficulty === 'hard' ? [2,4,10][level] : Math.min(3, base + level);
  const fraction = [.05, .12, .35][level];
  return { depth, timeMs: Math.max(15, Math.min([150, 1000, 15000][level], Math.floor(budgetMs * fraction))) };
}
