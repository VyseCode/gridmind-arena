import 'server-only';
export const ollamaUrl = () => (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
export type OllamaModel = { name: string; size?: number; remote_host?: string; remote_model?: string; capabilities?: string[] };
export async function localModels(signal?: AbortSignal): Promise<OllamaModel[]> {
  const response = await fetch(ollamaUrl() + '/api/tags', { cache: 'no-store', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(5000)]) : AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error('Ollama is unavailable');
  const data = await response.json() as { models?: OllamaModel[] };
  return (data.models ?? []).filter(m => typeof m.name === 'string' && !m.remote_host && !m.remote_model && !m.name.includes(':cloud'));
}
