import { localModels } from '@/lib/ollama';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const models = await localModels();
    return Response.json({ connected: true, models: models.map(m => m.name) });
  } catch {
    return Response.json({ connected: false, models: [], error: 'Cannot reach Ollama. Check OLLAMA_BASE_URL and start the Ollama server.' });
  }
}
