import { chessFromState, type ChessDifficulty, type ChessState } from '@/lib/chess/game';
import { searchChess } from '@/lib/chess/search';
import { generateWithTrace, localModels } from '@/lib/ollama';
import type { ModelTrace } from '@/lib/persistence/types';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  const started = performance.now();
  let body: { state?: ChessState; model?: string; difficulty?: ChessDifficulty; extendedThinking?: boolean };
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return Response.json({ error: 'Invalid request' }, { status: 400 });
  const { state, model, difficulty, extendedThinking = false } = body;
  if (!state || !chessFromState(state) || typeof model !== 'string' || !model || model.length > 200 ||
    !['easy','medium','hard'].includes(difficulty ?? '') || typeof extendedThinking !== 'boolean') {
    return Response.json({ error: 'Invalid chess position or settings' }, { status: 400 });
  }
  const search = searchChess(state, difficulty!, extendedThinking);
  if (!search || !search.choices.length) return Response.json({ error: 'Game is over' }, { status: 400 });
  const fallback = search.choices[0];
  const fallbackReason = `The search selected ${fallback.san} from the legal moves at depth ${search.depth}.`;
  let trace: ModelTrace | undefined;
  const deadline = AbortSignal.timeout(extendedThinking ? 120000 : 20000);
  const signal = AbortSignal.any([request.signal,deadline]);
  try {
    const selected = (await localModels(signal)).find(m => m.name === model);
    if (!selected) throw new Error('Model is not available locally');
    let thinking = extendedThinking && !!selected.capabilities?.includes('thinking');
    let payload = {
      model, think: thinking,
      format: { type: 'object', properties: {
        uci: { type: 'string', enum: search.choices.map(c => c.uci) },
        reason: { type: 'string', description: 'A brief explanation of the selected move' },
      }, required: ['uci','reason'] },
      options: { temperature: difficulty === 'easy' ? .7 : .1, num_predict: thinking ? 8192 : 100 },
      prompt: `Play chess. Position (FEN): ${state.fen}. Side to move: ${state.fen.split(' ')[1] === 'w' ? 'White' : 'Black'}. Recent moves (UCI): ${state.moves.slice(-12).join(' ') || 'none'}. Difficulty: ${difficulty}. Legal search candidates: ${search.choices.map(c => `${c.uci} (${c.san}, evaluation ${c.value})`).join('; ')}. Higher evaluations favor the moving side. Choose one candidate. Return JSON with uci and a short reason, at most 25 words.`,
    };
    let generated = await generateWithTrace(payload,signal);
    if (generated.status === 400 && thinking && !signal.aborted) {
      thinking = false;
      payload = { ...payload, think: false, options: { ...payload.options, num_predict: 100 } };
      generated = await generateWithTrace(payload,signal);
    }
    trace = generated.trace;
    if (!generated.ok) throw new Error('Model generation failed');
    const output = JSON.parse(String(trace.response.response ?? '')) as { uci?: string; reason?: string };
    if (!output.uci || !search.choices.some(c => c.uci === output.uci)) throw new Error('Invalid model move');
    const reason = typeof output.reason === 'string' ? output.reason.trim().replace(/\s+/g,' ').slice(0,400) : '';
    return Response.json({ uci: output.uci, actor: 'ollama', reason: reason || fallbackReason,
      reasonSource: reason ? 'model' : 'rules', trace, durationMs: Math.round(performance.now()-started),
      search: { depth: search.depth, nodes: search.nodes, timedOut: search.timedOut } });
  } catch {
    if (request.signal.aborted) return new Response(null,{ status: 499 });
    return Response.json({ uci: fallback.uci, actor: 'engine', reason: fallbackReason, reasonSource: 'rules',
      trace, durationMs: Math.round(performance.now()-started),
      search: { depth: search.depth, nodes: search.nodes, timedOut: search.timedOut } });
  }
}
