'use client';
import { Database, RotateCcw } from 'lucide-react';
export function SaveStatus({ error, busy, retry }: { error: string; busy: boolean; retry: () => void }) {
  if (!error && !busy) return null;
  return <div className={'save-status ' + (error ? 'save-error' : '')} role="status">
    <Database size={16}/><span>{error || 'Saving move to MongoDB…'}</span>
    {error && <button className="small-button" onClick={retry}><RotateCcw size={14}/> Retry save</button>}
  </div>;
}
