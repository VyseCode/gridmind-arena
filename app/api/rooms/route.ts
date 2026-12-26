import { generateWithTrace, localModels } from '@/lib/ollama';
import { moods, promptFor, readReply, type TextMessage } from '@/lib/rooms/chat';

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const { topic, history, model, extended = false } = body ?? {};
  if (typeof topic !== 'string' || !topic.trim() || topic.length > 160 ||
    typeof model !== 'string' || !model || typeof extended !== 'boolean' ||
    !Array.isArray(history) || history.length > 16 ||
    !history.every((m: TextMessage,i: number) => m?.from === i%2 && typeof m.text === 'string' && m.text.length <= 160)) {
    return Response.json({ error: 'Invalid conversation.' }, { status: 400 });
  }
  const started = performance.now();
  const signal = AbortSignal.any([request.signal,AbortSignal.timeout(extended ? 120000 : 60000)]);
  try {
    const selected = (await localModels(signal)).find(m => m.name === model);
    if (!selected) return Response.json({ error: 'Choose an installed local model in Debug.' },{status: 400});
    const think = extended && !!selected.capabilities?.includes('thinking');
    const payload = {
      model, think, prompt: promptFor(topic,history),
      options: { temperature: .89, repeat_penalty: 1.15, num_predict: think ? 4096 : 160 },
      format: { type:'object', properties:{ reaction:{type:'string',enum:moods},text:{type:'string'} },required:['reaction','text'] },
    };
    const result = await generateWithTrace(payload,signal);
    if (!result.ok) throw new Error();
    const reply = readReply(String(result.trace.response.response));
    return Response.json({ ...reply, ms: Math.round(performance.now()-started) });
  } catch {
    return Response.json({ error: signal.aborted ? 'Reply timed out. Retry or change models in Debug.' : 'Could not get a valid text from Ollama. Check the model and retry.' },{status:503});
  }
}
