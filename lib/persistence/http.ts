import 'server-only';
import { StoreError } from './service';
export function storeError(error: unknown) {
  if (error instanceof StoreError) return Response.json({ error: error.message }, { status: error.status });
  console.error('Gridmind database operation failed', error instanceof Error ? error.message : 'Unknown error');
  return Response.json({ error: 'MongoDB is unavailable. Check the local connection and retry.' }, { status: 503 });
}
