'use client';
import { Bot } from 'lucide-react';
export function PureLlmToggle({ enabled, onChange }: { enabled: boolean; onChange: (value: boolean) => void }) {
  return <label className="thinking-toggle">
    <span className="thinking-toggle-icon"><Bot size={18}/></span>
    <span className="thinking-toggle-text"><strong>Pure LLM control</strong><small>{enabled ? 'Model selects paddle positions live' : 'Predictive real-time controller'}</small></span>
    <input type="checkbox" role="switch" checked={enabled} onChange={e => onChange(e.target.checked)} aria-label="Pure LLM control"/>
    <span className="switch-track" aria-hidden="true"/>
  </label>;
}
