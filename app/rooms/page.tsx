'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCheck, ChevronDown, MessageCircle, Moon, Pause, Play, RefreshCw, RotateCcw, SlidersHorizontal, Smartphone, Sparkles, StepForward, X } from 'lucide-react';
import { LabHeader } from '@/components/lab-header';
import { advanceClock, formatClock, lightAt, sleepingAt } from '@/lib/rooms/clock';
import { ThinkingToggle } from '@/components/thinking-toggle';
import { names, topics, type Mood, type TextMessage } from '@/lib/rooms/chat';
import './rooms.css';

const initial = { topic: topics[0], models: ['',''], extended: false, pace: 1, cycle: true, cycleSeconds: 240 };
const expressions = { laugh:'😂', surprise:'😮', smile:'✨', love:'💗', tease:'😼' };
const storage = 'gridmind-neighbors-v1';
type Phase = 'idle' | 'delivered' | 'reading' | 'reacting' | 'typing';
function wait(ms:number, signal:AbortSignal) {
  return new Promise<void>((resolve,reject) => {
    const timer = setTimeout(resolve,ms);
    signal.addEventListener('abort', () => {clearTimeout(timer); reject(signal.reason);}, {once:true});
  });
}
export default function Rooms() {
  const [config,setConfig] = useState(initial), [draft,setDraft] = useState(initial);
  const [models,setModels] = useState<string[]>([]);
  const [connection,setConnection] = useState<'checking'|'online'|'offline'>('checking');
  const [messages,setMessages] = useState<TextMessage[]>([]);
  const [run,setRun] = useState<'play'|'step'|'paused'>('paused');
  const [phase,setPhase] = useState<Phase>('idle');
  const [mood,setMood] = useState<Mood>('smile');
  const [error,setError] = useState(''), [warning,setWarning] = useState('');
  const dialog = useRef<HTMLDialogElement>(null), feed = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDialogElement>(null), thread = useRef<HTMLDivElement>(null);
  const [owner,setOwner] = useState(0);
  const [readCount,setReadCount] = useState(0);
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  },[messages,phase,owner]);
  const [minute,setMinute] = useState(20*60);
  const clockRef = useRef(20*60);
  const asleep = sleepingAt(minute), daylight = lightAt(minute);
  const [ready,setReady] = useState(false);
  const turn = messages.length%2;
  const playing = run !== 'paused';
  const available = config.models.every(m => models.includes(m));
  async function discover() {
    setConnection('checking');
    try {
      const data = await (await fetch('/api/models',{cache:'no-store'})).json();
      if (!data.connected) throw new Error();
      const list:string[] = data.models;
      setModels(list); setConnection('online');
      const preferred = list.find(m => /^astra(:|$)/i.test(m)) ?? list.find(m => m==='gemma4:e2b') ?? list[0] ?? '';
      const fill = (c: typeof initial) => ({...c,models:c.models.map(m => list.includes(m) ? m : preferred)});
      setConfig(fill); setDraft(fill);
    } catch { setConnection('offline'); setModels([]); }
  }
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(storage) || 'null');
        if (saved && typeof saved.config?.topic === 'string' && saved.config.models?.length === 2 && Array.isArray(saved.messages)) {
          setConfig({...initial,...saved.config}); setDraft({...initial,...saved.config}); setMinute(saved.minute ?? 20*60); clockRef.current = saved.minute ?? 20*60; setMessages(saved.messages); setReadCount(saved.readCount ?? 0);
        }
      } catch { setWarning('Browser history is unavailable.'); }
      setReady(true); void discover();
    },0);
    return () => clearTimeout(timer);
  },[]);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(storage,JSON.stringify({config,messages,readCount,minute})); }
    catch { return void setTimeout(() => setWarning('This conversation could not be saved in the browser.'),0); }
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  },[ready,config,messages,readCount,minute]);
  useEffect(() => {
    if (!ready || !config.cycle) return;
    let previous = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      clockRef.current = advanceClock(clockRef.current, now-previous, config.cycleSeconds);
      previous = now;
      setMinute(clockRef.current);
    },250);
    return () => clearInterval(timer);
  },[ready,config.cycle,config.cycleSeconds]);
  useEffect(() => {
    if (!playing || !available || asleep) return;
    const control = new AbortController(), signal = control.signal;
    const model = config.models[turn];
    const delay = (ms:number) => wait(ms*config.pace,signal);
    async function send() {
      try {
        if (messages.length) {
          setPhase('delivered'); await delay(800); setPhase('reading'); setReadCount(messages.length);
          await delay(1000);
        } else setPhase('typing');
        // Keep the opening speaker aligned even when older turns leave the context window.
        const history = messages.slice(turn ? -15 : -16).map(({from,text}) => ({from,text}));
        const response = await fetch('/api/rooms',{method:'POST',signal,headers:{'Content-Type':'application/json'},
          body:JSON.stringify({topic:config.topic,model,extended:config.extended,history})});
        const reply = await response.json();
        if (signal.aborted) return;
        if (!response.ok) throw new Error(reply.error);
        if (messages.length) {
          setMood(reply.reaction); setPhase('reacting'); await delay(1450);
        }
        setPhase('typing'); await delay(Math.min(2600,850+reply.text.length*18));
        if (signal.aborted) return;
        const message = {from:turn,text:reply.text,reaction:reply.reaction,at:Date.now(),model,ms:reply.ms};
        setMessages(old => [...old,message]);
        setPhase('idle');
        if (run==='step') setRun('paused');
      } catch (e) {
        if (!signal.aborted) { setRun('paused'); setPhase('idle'); setError(e instanceof Error ? e.message : 'Unable to send.'); }
      }
    }
    const timer = setTimeout(send,0);
    return () => {clearTimeout(timer); control.abort();};
  },[playing,available,config,messages,turn,run,asleep]);
  function pause() { setRun('paused'); setPhase('idle'); }
  function debug() { pause(); setDraft(config); dialog.current?.showModal(); }
  function start(mode:'play'|'step') { setError(''); setRun(mode); }
  function clear() { pause(); setError(''); setReadCount(0); setMessages([]); }
  const nextTopic = draft.topic.trim();
  return <div className="app-shell neighbors"><LabHeader rooms connection={connection} onRefresh={() => {pause(); void discover();}}/>
    <main className="workspace">
      <div className="room-heading">
        <div><div className="eyebrow"><span className="eyebrow-line"/> AGENT ROOMS / AFTER HOURS</div><h1>Next door<span className="heading-dot">.</span></h1></div>
        <button className="small-button" onClick={debug}><SlidersHorizontal size={16}/> Debug</button>
      </div>
      <div className="room-clock panel">
        <span><Moon size={16}/> <b>{formatClock(minute)}</b> · {asleep ? 'Sleeping' : daylight > .8 ? 'Daytime' : 'Evening / dawn'}</span>
        <small>{config.cycle ? 'Clock running' : 'Clock paused'}</small>
      </div>
      <section className="room-stage" aria-label="Neighboring bedrooms" style={{'--daylight': daylight} as React.CSSProperties} data-daylight={daylight > .5 ? 'day' : 'night'}>
        {names.map((name,i) => {
          const text = messages.findLast(m => m.from === i);
          const active = playing && !asleep && turn===i;
          const reacting = active && phase==='reacting', typing = active && phase==='typing';
          const status = asleep ? 'Sleeping' : !playing ? messages.length ? 'Paused' : 'Ready' : !active ? 'Waiting' : phase==='reading' ? 'Reading' : reacting ? 'Reacting' : typing ? 'Typing' : 'New text';
          const pose = asleep ? 1 : !reacting ? 0 : mood==='surprise' ? 2 : mood==='smile' ? 0 : 1;
          return <article key={name} className={'bedroom side'+i} data-phase={asleep ? 'sleeping' : active ? phase : 'idle'}>
            <button className="room-name" aria-label={'Open '+name+'’s phone'} onClick={() => {
              setOwner(i); phone.current?.showModal();
              if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
            }}><i/>{name} <small>{status}</small><Smartphone size={14}/></button>
            <div className="room-bubble" key={typing ? 'typing' : text?.at ?? 'start'}>
              {typing ? <span className="texting" aria-label="Typing"><i/><i/><i/></span> : text ? <span className="bubble-copy">{text.text}</span> :
                <span className="standby"><Smartphone size={15}/> {active && messages.length ? 'New message' : 'Phone ready'}</span>}
            </div>
            <div className="room-character">
              <div className="room-sprite" style={{backgroundPosition: (pose*50)+'% '+(i*100)+'%'}} role="img" aria-label={name+' holding a phone, '+status}/>
              {asleep && <span className="sleep-z" aria-label="Sleeping">z Z z</span>}
              {reacting && <span className="room-emote">{expressions[mood]}</span>}
              {active && phase==='delivered' && <span className="room-emote"><MessageCircle fill="#fff" color="#534274" size={36}/></span>}
            </div>
          </article>;
        })}
      </section>
      <div className="room-bar panel">
        <button onClick={debug} className="room-topic"><Moon size={19}/><span><small>Chat topic</small>{config.topic}</span><ChevronDown size={16}/></button>
        <div className="room-actions">
          <button className="small-button" title="Clear this chat" aria-label="Clear chat" disabled={!messages.length && !playing} onClick={clear}><RotateCcw size={17}/></button>
          <button className="small-button" disabled={!available || playing} onClick={() => start('step')}><StepForward size={16}/> Step</button>
          <button className="start-button" disabled={!available} onClick={() => playing ? pause() : start('play')}>{playing ? <Pause size={16}/> : <Play size={16}/>} {playing ? 'Pause' : messages.length ? 'Resume' : 'Start chat'}</button>
        </div>
      </div>
      {connection !== 'checking' && !available && <div className="inline-error" role="alert">Start Ollama with a local model to chat. <button onClick={discover}>Reconnect</button></div>}
      {error && <div role="alert" className="inline-error">{error} <button onClick={() => start('play')}>Retry</button></div>}
      {warning && <p>{warning}</p>}
      <section className="activity-card panel">
        <div className="section-title"><span className="section-icon"><MessageCircle size={19}/></span><div><h2>Messages</h2><p>{messages.length} texts · Saved in this browser</p></div></div>
        <div ref={feed} role="log" className="room-feed">
          {!messages.length && <p>Start the chat to see Lumi and Nori text each other.</p>}
          {messages.map((m,i) => <div key={i} className={'room-text side'+m.from}>
            <strong>{names[m.from]}</strong><div>{m.text}<small>{m.model} · {(m.ms/1000).toFixed(1)}s · {new Date(m.at).toLocaleTimeString()} {messages[i+1] && <><CheckCheck size={14}/> {expressions[messages[i+1].reaction]}</>}</small></div>
          </div>)}
        </div>
      </section>
    </main>
    <dialog ref={phone} className={'phone-view side'+owner} aria-label={names[owner]+'’s phone'}>
      <div className="room-heading"><div><small>{names[owner]}’s phone</small><h2>{names[1-owner]}</h2></div>
        <button className="small-button" aria-label="Close phone" onClick={() => phone.current?.close()}><X size={16}/></button></div>
      <div ref={thread} className="thread" role="log">
        {!messages.length && <small>No messages yet</small>}
        {messages.map((m,i) => <div key={i} className={m.from===owner?'outgoing':'incoming'}>
          <p>{m.text}</p>
          <small>{new Date(m.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}
            {m.from===owner && (i<readCount?' · Read':' · Delivered')} {messages[i+1] && expressions[messages[i+1].reaction]}</small>
        </div>)}
        {phase==='typing' && <small>{names[turn]} is typing…</small>}
      </div>
    </dialog>
    <dialog className="room-debug" aria-label="Debug menu" ref={dialog}>
      <form onSubmit={e => {e.preventDefault(); if(!nextTopic)return; if(nextTopic!==config.topic)clear(); setConfig({...draft,topic:nextTopic}); setError(''); dialog.current?.close();}}>
        <div className="room-heading"><h2>Debug menu</h2><button type="button" className="small-button" aria-label="Close" onClick={() => dialog.current?.close()}><X size={16}/></button></div>
        <div className="field-heading"><Sparkles size={16}/> Pick a topic</div>
        <div className="room-presets">{topics.map(t => <button type="button" key={t} aria-pressed={draft.topic===t} onClick={() => setDraft({...draft,topic:t})}>{t}</button>)}</div>
        <label>Custom topic<input required maxLength={160} value={draft.topic} onChange={e => setDraft({...draft,topic:e.target.value})}/></label>
        {names.map((n,i) => <label key={n}>{n} · local model<select value={draft.models[i]} onChange={e => setDraft({...draft,models:draft.models.map((m,j) => i===j ? e.target.value : m)})}>{models.map(m => <option key={m}>{m}</option>)}</select></label>)}
        <button type="button" className="small-button" onClick={discover}><RefreshCw size={14}/> Refresh models</button>
        <label>Conversation pace<select value={draft.pace} onChange={e => setDraft({...draft,pace:Number(e.target.value)})}><option value="0.5">Quick</option><option value="1">Natural</option><option value="1.8">Relaxed</option></select></label>
        <label>Day and night cycle<select value={draft.cycle ? 'on' : 'off'} onChange={e => setDraft({...draft,cycle:e.target.value==='on'})}>
          <option value="on">Automatic</option><option value="off">Paused clock</option></select></label>
        <label>Length of a full day<select value={draft.cycleSeconds} onChange={e => setDraft({...draft,cycleSeconds:Number(e.target.value)})}>
          <option value={60}>1 minute</option><option value={240}>4 minutes</option><option value={600}>10 minutes</option></select></label>
        <label>Room time<input type="time" value={formatClock(minute)} onChange={e => {
          const [h,m] = e.target.value.split(':').map(Number);
          if (Number.isFinite(h) && Number.isFinite(m)) {clockRef.current = h*60+m; setMinute(clockRef.current);}
        }}/></label>
        <p>Sleep runs from 22:00 to 07:00. Chat resumes at dawn if it was playing.</p>
        <ThinkingToggle enabled={draft.extended} onChange={extended => setDraft({...draft,extended})}/>
        <p>{nextTopic!==config.topic ? 'Changing the topic clears the current transcript.' : 'Chat stays paused until you press Start or Resume.'}</p>
        <button className="start-button" disabled={!nextTopic}>{nextTopic!==config.topic ? 'Apply and clear chat' : 'Apply settings'}</button>
      </form>
    </dialog>
  </div>;
}
