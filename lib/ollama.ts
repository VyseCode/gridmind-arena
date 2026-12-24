import 'server-only';
export const ollamaUrl = () => (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
export type OllamaModel = { name: string; size?: number; remote_host?: string; remote_model?: string; capabilities?: string[] };
export async function localModels(signal?: AbortSignal): Promise<OllamaModel[]> {
  const response = await fetch(ollamaUrl() + '/api/tags', { cache: 'no-store', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(5000)]) : AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error('Ollama is unavailable');
  const data = await response.json() as { models?: OllamaModel[] };
  return (data.models ?? []).filter(m => typeof m.name === 'string' && !m.remote_host && !m.remote_model && !m.name.includes(':cloud'));
}

// Read Ollama's NDJSON stream so a timeout can still retain the thinking already returned.
export async function generateWithTrace(payload: Record<string, unknown>, signal: AbortSignal) {
  const request = { ...payload, stream: true };
  const response: Record<string, unknown> = { thinking: '', response: '', done: false };
  const trace = { request, response };
  let status = 0;
  try {
    const result = await fetch(ollamaUrl() + '/api/generate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal, body: JSON.stringify(request),
    });
    status = result.status;
    if (!result.ok || !result.body) return { ok: false, status, trace };
    const reader = result.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    function consume(line: string) {
      if (!line.trim()) return;
      const chunk = JSON.parse(line) as Record<string, unknown>;
      const thinking = typeof chunk.thinking === 'string' ? chunk.thinking : '';
      const output = typeof chunk.response === 'string' ? chunk.response : '';
      const previousThinking = String(response.thinking ?? '');
      const previousOutput = String(response.response ?? '');
      Object.assign(response, chunk, { thinking: previousThinking + thinking, response: previousOutput + output });
    }
    while (true) {
      const part = await reader.read();
      buffer += decoder.decode(part.value, { stream: !part.done });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) consume(line);
      if (part.done) { consume(buffer); break; }
    }
    return { ok: response.done === true && !response.error, status, trace };
  } catch (error) {
    response.error = signal.aborted ? 'Generation interrupted or timed out' : error instanceof Error ? error.message : 'Generation failed';
    return { ok: false, status, trace };
  }
}
