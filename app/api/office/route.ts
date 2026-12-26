import { readWork, workPrompt } from '@/lib/office/tasks';
import { localModels, ollamaUrl } from '@/lib/ollama';
export async function POST(request: Request) {
  const body = await request.json().catch(()=>null);
  if (!body || !Number.isInteger(body.employee) || body.employee < 0 || body.employee > 1 ||
    typeof body.task !== 'string' || !body.task.trim() || body.task.length > 500 ||
    typeof body.model !== 'string' || !body.model || body.model.length > 200 || typeof body.extended !== 'boolean') {
    return Response.json({error:'Invalid assignment.'},{status:400});
  }
  const started = performance.now();
  const signal = AbortSignal.any([request.signal,AbortSignal.timeout(body.extended ? 180000 : 90000)]);
  try {
    const selected = (await localModels(signal)).find(m=>m.name===body.model);
    if (!selected) return Response.json({error:'Select an installed local model in Office settings.'},{status:400});
    const think = body.extended && !!selected.capabilities?.includes('thinking');
    const response = await fetch(ollamaUrl()+'/api/generate',{method:'POST',signal,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({model:body.model,stream:false,think,options:{temperature:.75,num_predict:think?8192:1000},
        prompt:workPrompt(body.employee,body.task)})});
    if (!response.ok) throw new Error();
    const data = await response.json();
    return Response.json({result:readWork(String(data.response ?? '')),model:body.model,ms:Math.round(performance.now()-started)});
  } catch {
    if (request.signal.aborted) return new Response(null,{status:499});
    return Response.json({error:'Could not complete the assignment. Check Ollama and retry.'},{status:503});
  }
}
