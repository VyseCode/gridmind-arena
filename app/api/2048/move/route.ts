import { DIRECTIONS, slide, validDirections, rankDirections, type Direction, type TileDifficulty } from '@/lib/2048/game';
import { assessPosition, decisionBudget, DEFAULT_MAX_SECONDS, CLASSIC_BUDGET_MS, searchLimits, type AgentStrategy, type DecisionReport } from '@/lib/2048/planning';
import { classicMove } from '@/lib/2048/classic-agent';
import { searchPosition } from '@/lib/2048/search';
import type { ModelTrace } from '@/lib/persistence/types';
import { generateWithTrace, localModels } from '@/lib/ollama';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  let body: { board?: number[]; difficulty?: TileDifficulty; model?: string; maxTimeSeconds?: number; strategy?: AgentStrategy; extendedThinking?: boolean };
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return Response.json({ error: 'Invalid body' }, { status: 400 });
  const { board, difficulty, model, maxTimeSeconds = DEFAULT_MAX_SECONDS, strategy = 'adaptive', extendedThinking = false } = body;
  if (!Array.isArray(board) || board.length !== 16 || !board.every(v => Number.isSafeInteger(v) && (v === 0 || (v >= 2 && v <= 2**30 && Number.isInteger(Math.log2(v))))) ||
      !['easy','medium','hard'].includes(difficulty ?? '') || typeof model !== 'string' || !model ||
      !Number.isInteger(maxTimeSeconds) || maxTimeSeconds < 10 || maxTimeSeconds > 180 || !['adaptive','classic'].includes(strategy) || typeof extendedThinking !== 'boolean') {
    return Response.json({ error: 'Invalid board or settings' }, { status: 400 });
  }
  if (!validDirections(board).length) return Response.json({ error: 'No legal moves' }, { status: 400 });

  if (strategy === 'classic') return classicMove(board, difficulty!, model, request.signal, extendedThinking);

  const started = performance.now();
  const position = assessPosition(board);
  const budgetMs = extendedThinking ? decisionBudget(position.pressure, maxTimeSeconds) : CLASSIC_BUDGET_MS;
  const deadline = AbortSignal.timeout(budgetMs);
  const signal = AbortSignal.any([request.signal, deadline]);
  const limits = searchLimits(position.pressure, difficulty!, budgetMs);
  const search = extendedThinking
    ? await searchPosition(board, { ...limits, signal })
    : { ranks: rankDirections(board, difficulty!), depth: difficulty === 'hard' ? 2 : 1, nodes: 0 };
  if (request.signal.aborted) return new Response(null, { status: 499 });

  const ranks = search.ranks;
  const allowed = !extendedThinking && difficulty === 'hard'
    ? ranks.filter(r => r.value >= ranks[0].value - .01).map(r => r.direction)
    : difficulty === 'easy' ? ranks.map(r => r.direction)
    : difficulty === 'medium' ? ranks.slice(0, 2).map(r => r.direction)
    : ranks.filter(r => r.value >= ranks[0].value - Math.max(2, Math.abs(ranks[0].value) * .002)).map(r => r.direction);
  const facts = allowed.map(d => `${d}: merge gain ${slide(board,d).gain}, search value ${Math.round(ranks.find(r => r.direction === d)!.value)}`).join('\n');
  let modelThinking = false;
  let trace: ModelTrace | undefined;
  const report = (): DecisionReport => ({
    pressure: position.pressure, budgetMs, elapsedMs: Math.round(performance.now() - started),
    depth: search.depth, nodes: search.nodes, timedOut: deadline.aborted, modelThinking, extendedThinking,
  });
  try {
    const models = await localModels(signal);
    const selected = models.find(m => m.name === model);
    if (!selected) throw new Error('Model is not available locally');
    modelThinking = extendedThinking && !!selected.capabilities?.includes('thinking');
    let payload = {
        model, stream: false, think: modelThinking,
        format: { type: 'object', properties: {
          direction: { type: 'string', enum: allowed }, reason: { type: 'string' },
        }, required: ['direction','reason'] },
        options: { temperature: difficulty === 'easy' ? .9 : .2, num_predict: modelThinking ? 8192 : extendedThinking && position.pressure === 'elevated' ? 256 : 110 },
        prompt: `Play 2048. Slide all tiles in one direction. Equal adjacent tiles merge once per move. Prioritize survival, open space and large tiles near a corner.\nBoard (0 is empty):\n${[0,4,8,12].map(i => board.slice(i,i+4).join(' ')).join('\n')}\nDifficulty: ${difficulty}. Position pressure: ${position.pressure}. ${position.description}.\nLookahead completed ${search.depth} moves. Allowed directions: ${allowed.join(', ')}. Higher search values are preferred.\nVerified move data:\n${facts}\nChoose an allowed direction. Explain in one short sentence why it is useful, using the move data. Return JSON with direction and reason.`,
    };
    let generated = await generateWithTrace(payload, signal);
    if (generated.status === 400 && modelThinking && !signal.aborted) {
      modelThinking = false;
      payload = { ...payload, think: false, options: { ...payload.options, num_predict: 110 } };
      generated = await generateWithTrace(payload, signal);
    }
    trace = generated.trace;
    if (!generated.ok) throw new Error('Ollama request failed or timed out');
    const data = trace.response;
    const move = JSON.parse(typeof data.response === 'string' ? data.response : '') as { direction?: Direction; reason?: string };
    if (!move.direction || !DIRECTIONS.includes(move.direction) || !allowed.includes(move.direction)) throw new Error('Invalid direction');
    const reason = typeof move.reason === 'string' ? move.reason.trim().replace(/\s+/g, ' ').slice(0,240) : '';
    return Response.json({
      direction: move.direction, actor: 'ollama', reason: reason || `The search selected ${move.direction} to preserve the board position.`,
      reasonSource: reason ? 'model' : 'rules', decision: report(), trace,
    });
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    const direction = difficulty === 'easy' && !deadline.aborted ? allowed[Math.floor(Math.random()*allowed.length)] : ranks[0].direction;
    return Response.json({
      direction, actor: 'engine', reason: `The search selected ${direction} after ${search.depth} lookahead moves.`,
      reasonSource: 'rules', decision: report(), trace,
    });
  }
}
