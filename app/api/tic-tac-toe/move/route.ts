import { candidateMoves, explainMove, legalMoves, result, type Board, type Difficulty, type Mark } from '@/lib/tic-tac-toe/game';
import type { ModelTrace } from '@/lib/persistence/types';
import { generateWithTrace, localModels } from '@/lib/ollama';

const guidance: Record<Difficulty, string> = {
  easy: 'Play casually. Pick any legal square that feels reasonable. You may miss threats and opportunities. Do not search ahead.',
  medium: 'Play tactically. Take an immediate win or block an immediate opponent win when required. Otherwise favor the center or a corner. Do not perform exhaustive search.',
  hard: 'Choose an optimal allowed square. The allowed squares have already been checked by minimax.',
};
export async function POST(request: Request) {
  let body: { board?: Board; mark?: Mark; difficulty?: Difficulty; model?: string; extendedThinking?: boolean };
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  const { board, mark, difficulty, model, extendedThinking = false } = body;
  if (!Array.isArray(board) || board.length !== 9 || !board.every(v => v === null || v === 'X' || v === 'O') ||
      (mark !== 'X' && mark !== 'O') || !['easy','medium','hard'].includes(difficulty ?? '') ||
      typeof model !== 'string' || !model || typeof extendedThinking !== 'boolean' || result(board)) {
    return Response.json({ error: 'Invalid game state or model' }, { status: 400 });
  }
  const x = board.filter(v => v === 'X').length, o = board.filter(v => v === 'O').length;
  if (!((x === o && mark === 'X') || (x === o + 1 && mark === 'O'))) {
    return Response.json({ error: 'Invalid turn' }, { status: 400 });
  }
  const allowed = candidateMoves(board, mark, difficulty!);
  if (!allowed.length) return Response.json({ error: 'No legal moves' }, { status: 400 });
  const started = performance.now();
  let trace: ModelTrace | undefined;
  // Never forward requests to cloud models or uninstalled model names.
  try {
    const models = await localModels();
    const selected = models.find(m => m.name === model);
    if (!selected) throw new Error('Model is not available locally');
    const diagram = [0,3,6].map(start => board.slice(start, start + 3).map((v,i) => v ?? String(start+i+1)).join(' | ')).join('\n');
    const facts = allowed.map(index => `${index + 1}: ${explainMove(board, mark, index, difficulty!)}`).join('\n');
    let payload = {
        model, stream: false, think: extendedThinking && !!selected.capabilities?.includes('thinking'),
        format: { type: 'object', properties: {
          cell: { type: 'integer', enum: allowed.map(i => i+1) },
          reason: { type: 'string', description: 'One short sentence explaining the selected move' },
        }, required: ['cell', 'reason'] },
        options: { temperature: difficulty === 'easy' ? 0.9 : difficulty === 'medium' ? 0.4 : 0.1, num_predict: extendedThinking && selected.capabilities?.includes('thinking') ? 8192 : 100 },
        prompt: `You are playing tic-tac-toe as ${mark}. Cells are numbered 1 to 9 from left to right, top to bottom.\nBoard:\n${diagram}\nDifficulty: ${difficulty}. ${guidance[difficulty!]}\nLegal cells: ${legalMoves(board).map(i => i+1).join(', ')}. Allowed cells: ${allowed.map(i => i+1).join(', ')}.\nVerified facts for allowed cells:\n${facts}\nChoose exactly one allowed cell. In reason, explain your choice in one brief sentence (at most 25 words), using the verified facts. Do not claim a win or immediate block unless the facts say so. Return only JSON with integer cell and string reason.`,
    };
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(extendedThinking ? 180000 : 120000)]);
    let generated = await generateWithTrace(payload, signal);
    if (generated.status === 400 && payload.think) {
      payload = { ...payload, think: false, options: { ...payload.options, num_predict: 100 } };
      generated = await generateWithTrace(payload, signal);
    }
    trace = generated.trace;
    if (!generated.ok) throw new Error('Ollama request failed or timed out');
    const data = trace.response;
    const move = JSON.parse(typeof data.response === 'string' ? data.response : '') as { cell?: number; reason?: string };
    const index = typeof move.cell === 'number' ? move.cell - 1 : -1;
    if (!allowed.includes(index)) throw new Error('Invalid model move');
    const modelReason = typeof move.reason === 'string' ? move.reason.trim().replace(/\s+/g, ' ').slice(0, 240) : '';
    const verified = explainMove(board, mark, index, difficulty!);
    const claimsWin = /\b(completes? (a |the )?winning line|wins? (the )?(game|match))\b/i.test(modelReason);
    const claimsBlock = /\bblocks? (an? |the )?(immediate |opponent.?s? )?(win|winning line)\b/i.test(modelReason);
    const grounded = !!modelReason && (!claimsWin || verified.includes('complete a winning line'))
      && (!claimsBlock || verified.includes('blocks an immediate opponent win'));
    return Response.json({ index, actor: 'ollama', reason: grounded ? modelReason : verified, reasonSource: grounded ? 'model' : 'rules', trace, durationMs: Math.round(performance.now() - started) });
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    const index = difficulty === 'easy' ? allowed[Math.floor(Math.random() * allowed.length)] : allowed[0];
    return Response.json({ index, actor: 'engine', reason: explainMove(board, mark, index, difficulty!), reasonSource: 'rules', warning: error instanceof Error ? error.message : 'Ollama request failed', trace, durationMs: Math.round(performance.now() - started) });
  }
}
