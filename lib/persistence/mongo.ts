import 'server-only';
import { MongoClient, type Db, type Collection } from 'mongodb';
import type { GameEvent, GameSession } from './types';

declare global { var gridmindMongo: Promise<Db> | undefined; }
async function connect(): Promise<Db> {
  const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017', {
    serverSelectionTimeoutMS: 4000, connectTimeoutMS: 4000,
  });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || 'gridmind_arena');
  await Promise.all([
    db.collection('sessions').createIndex({ createdAt: -1 }),
    db.collection('sessions').createIndex({ game: 1, status: 1, updatedAt: -1 }),
    db.collection('events').createIndex({ sessionId: 1, sequence: 1 }, { unique: true }),
  ]);
  return db;
}
export async function collections(): Promise<{ sessions: Collection<GameSession>; events: Collection<GameEvent>; metrics: Collection<{ _id: string; bestScore: number; updatedAt: string }> }> {
  if (!globalThis.gridmindMongo) {
    globalThis.gridmindMongo = connect().catch(error => { globalThis.gridmindMongo = undefined; throw error; });
  }
  const db = await globalThis.gridmindMongo;
  return { sessions: db.collection<GameSession>('sessions'), events: db.collection<GameEvent>('events'), metrics: db.collection('legacy_metrics') };
}
