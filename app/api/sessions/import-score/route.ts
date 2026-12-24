import { collections } from '@/lib/persistence/mongo';
import { StoreError } from '@/lib/persistence/service';
import { storeError } from '@/lib/persistence/http';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!body || !Number.isSafeInteger(body.score) || body.score < 0) throw new StoreError('Invalid legacy score');
    const { metrics } = await collections();
    await metrics.updateOne({ _id: '2048-browser-best' }, {
      $max: { bestScore: body.score }, $set: { updatedAt: new Date().toISOString() },
    }, { upsert: true });
    return Response.json({ ok: true });
  } catch (error) { return storeError(error); }
}
