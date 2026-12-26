export const employees = ['Lumi','Nori'] as const;
export const assignments = [
  'Draft a playful welcome email for a moonlight café.',
  'Write a short product description for a self-watering desk plant.',
  'Create a five-item checklist for a cozy office movie night.',
  'Draft a concise status update for a fictional star-mapping project.',
  'Write a useful guide to organizing digital sticky notes.',
  'Create a short announcement for a tiny office pet adoption day.',
];
export type Work = { id:string; employee:number; task:string; result:string; model:string; at:number; ms:number };
export function workPrompt(employee:number,task:string) {
  return 'You are ' + employees[employee] + ', a friendly creative office coworker. Complete this writing task directly. Keep it useful, concise, and playful when appropriate. Return only the finished deliverable. Do not claim to have sent emails, edited files, or performed external actions. Task: ' + JSON.stringify(task);
}
export function readWork(text:string) {
  const result = text.trim();
  if (!result || result.length > 12000) throw new Error('Invalid deliverable');
  return result;
}
