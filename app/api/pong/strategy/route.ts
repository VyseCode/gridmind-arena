import { BALL_SPEEDS, ballSpeedScale, type BallSpeed, FIELD_H, FIELD_W, preferredAim, type Aim, type PongState, type Side } from '@/lib/pong/game';
import { generateWithTrace, localModels } from '@/lib/ollama';
import type { ModelTrace } from '@/lib/persistence/types';

export async function POST(request: Request) {
  let body: { state?: PongState; side?: Side; model?: string; extendedThinking?: boolean; ballSpeed?: BallSpeed };
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const s = body?.state, side = body?.side;
  if (!s || !['left','right'].includes(side ?? '') || typeof body.model !== 'string' || !body.model ||
    !s.ball || ![s.ball.x,s.ball.y,s.ball.vx,s.ball.vy,s.left,s.right,s.tick,s.leftScore,s.rightScore,s.serveTicks].every(Number.isFinite) ||
    s.ball.x < -20 || s.ball.x > FIELD_W+20 || s.ball.y < 0 || s.ball.y > FIELD_H || s.outcome ||
    (body.extendedThinking !== undefined && typeof body.extendedThinking !== 'boolean') ||
    (body.ballSpeed !== undefined && !BALL_SPEEDS.includes(body.ballSpeed))) {
    return Response.json({ error: 'Invalid Pong state or model' }, { status: 400 });
  }
  const preferred = preferredAim(s,side!);
  const started = performance.now(), deadline = AbortSignal.timeout(body.extendedThinking ? 90000 : 8000);
  const signal = AbortSignal.any([request.signal,deadline]);
  let trace: ModelTrace | undefined, thinking = false;
  const decision = () => ({ pressure: 'pong', budgetMs: body.extendedThinking ? 90000 : 8000,
    elapsedMs: Math.round(performance.now()-started), depth: 1, nodes: 0, timedOut: deadline.aborted,
    modelThinking: thinking, extendedThinking: body.extendedThinking === true });
  const fallback = () => Response.json({ side, aim: preferred, actor: 'engine', model: body.model,
    reason: `Aim ${preferred} to move the return away from the opposing paddle.`, decision: decision(), trace });
  try {
    const models = await localModels(signal), selected = models.find(m => m.name === body.model);
    if (!selected) return fallback();
    thinking = body.extendedThinking === true && !!selected.capabilities?.includes('thinking');
    let payload = { model: body.model, think: thinking, options: { temperature: .1, num_predict: thinking ? 4096 : 100 },
      format: { type: 'object', properties: { aim: { type: 'string', enum: ['top','center','bottom'] }, reason: { type: 'string' } }, required: ['aim','reason'] },
      prompt: `You are the ${side} Pong player. Field: 800x480, origin top left. Ball ${JSON.stringify({ ...s.ball, vx: s.ball.vx * ballSpeedScale(body.ballSpeed), vy: s.ball.vy * ballSpeedScale(body.ballSpeed) })}. Paddles left=${s.left}, right=${s.right}. Score ${s.leftScore}:${s.rightScore}. Choose the next return aim: top, center or bottom. The paddle controller handles interception. Aim away from the opponent when useful. Suggested aim: ${preferred}. Return JSON with aim and a short reason.` };
    let generated = await generateWithTrace(payload,signal);
    if (generated.status === 400 && thinking && !signal.aborted) {
      thinking = false; payload = { ...payload, think: false, options: { ...payload.options, num_predict: 100 } };
      generated = await generateWithTrace(payload,signal);
    }
    trace = generated.trace;
    if (!generated.ok) return fallback();
    const out = JSON.parse(String(trace.response.response)) as { aim?: Aim; reason?: string };
    if (!out.aim || !['top','center','bottom'].includes(out.aim)) return fallback();
    return Response.json({ side, aim: out.aim, actor: 'ollama', model: body.model,
      reason: typeof out.reason === 'string' ? out.reason.slice(0,400) : 'Selected a return angle.', decision: decision(), trace });
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return fallback();
  }
}
