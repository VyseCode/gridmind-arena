export const names = ['Lumi', 'Nori'] as const;
export const moods = ['laugh','surprise','smile','love','tease'] as const;
export type Mood = typeof moods[number];
export type TextMessage = { from: number; text: string; reaction: Mood; at: number; model: string; ms: number };
export const topics = [
  'A midnight snack heist', 'Opening a café for ghosts', 'A tiny dragon in the laundry',
  'Trading superpowers for a day', 'A suspiciously clever houseplant', 'Planning a surprise rooftop picnic',
];
export function promptFor(topic: string, history: TextMessage[]) {
  const index = history.length % 2;
  const character = index === 0
    ? 'Lumi, a dreamy white-haired moon spirit. You invent ridiculous plans, name everyday things and get excited easily.'
    : 'Nori, a sleepy cat-eared night owl with dry humor. You tease Lumi affectionately and spot hilarious practical problems.';
  const thread = history.slice(-16).map(m => names[m.from] + ': ' + m.text).join('\n');
  return `You are ${character} You and your best friend ${names[1-index]} are texting from neighboring bedrooms.
Playful topic: ${JSON.stringify(topic)}. Keep it kind and all-ages.
${thread ? 'Phone transcript (oldest first):\n' + thread : 'Start the chat with a specific funny idea about the topic.'}
Write ONLY your next short phone text (under 100 characters). Respond directly to the last text, add one new detail, and vary the rhythm. Avoid repeating phrases, constant questions, role labels and stage directions. Use an occasional emoji.
Return JSON. reaction is YOUR facial reaction to reading the last message: laugh, surprise, smile, love, or tease. text is your actual message.`;
}
export function readReply(raw: string): Pick<TextMessage,'text'|'reaction'> {
  const data = JSON.parse(raw);
  const text = typeof data?.text === 'string' ? data.text.trim().replace(/\s+/g,' ') : '';
  if (!text || text.length > 160 || !moods.includes(data.reaction)) throw new Error('Invalid reply');
  return { text, reaction: data.reaction };
}
