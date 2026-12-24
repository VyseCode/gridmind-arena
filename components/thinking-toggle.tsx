'use client';
import { BrainCircuit } from 'lucide-react';
export function ThinkingToggle({ enabled, onChange }: { enabled: boolean; onChange: (value: boolean) => void }) {
  return <label className="thinking-toggle">
    <span className="thinking-toggle-icon"><BrainCircuit size={18}/></span>
    <span className="thinking-toggle-text"><strong>Extended thinking</strong><small>{enabled ? 'Allow longer model reasoning' : 'Fast play · short explanations'}</small></span>
    <input type="checkbox" role="switch" checked={enabled} onChange={e => onChange(e.target.checked)} aria-label="Extended thinking"/>
    <span className="switch-track" aria-hidden="true"/>
  </label>;
}
