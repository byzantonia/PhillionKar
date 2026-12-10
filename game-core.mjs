export const TIER_ORDER = ['p', 'c', 's', 'r', 'd', 'k'];
export const TIER_COLORS = {p:'#8fa3c4',c:'#ff9f43',s:'#4de3ff',r:'#ff5252',d:'#9d7bff',k:'#ffd166'};
export const TIER_EMOJI = {p:'🫧',c:'🤡',s:'🐟',r:'🦑',d:'🏮',k:'🌟'};

export function normalize(value) {
  return String(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

export function validatePack(pack) {
  const game = pack?.game;
  if (!game || !Array.isArray(game.qs) || game.qs.length !== 7 || !Number.isFinite(game.secs) || game.secs <= 0) throw new Error('The pack must have seven questions and a positive timer.');
  for (const key of TIER_ORDER) if (!game.tiers?.[key]?.n || !Number.isFinite(game.tiers[key].pts) || game.tiers[key].pts < 0) throw new Error(`Invalid tier: ${key}`);
  for (const q of game.qs) {
    if (!q.q || !q.a?.length) throw new Error('A question is missing its prompt or answers.');
    for (const answer of q.a) if (!normalize(answer.t) || !TIER_ORDER.includes(answer.k) || !Array.isArray(answer.al) || answer.al.some(alias => typeof alias !== 'string')) throw new Error('An answer is invalid.');
  }
  return game;
}

export function distance(a, b) {
  let previous = Array.from({length:b.length+1}, (_, i) => i);
  for (let i=1; i<=a.length; i++) {
    const row = [i];
    for (let j=1; j<=b.length; j++) row[j] = Math.min(row[j-1]+1, previous[j]+1, previous[j-1]+(a[i-1]===b[j-1]?0:1));
    previous = row;
  }
  return previous[b.length];
}

export function matchAnswer(question, guess) {
  const input = normalize(guess);
  if (!input) return {type:'miss'};
  const entries = question.a.map(answer => ({answer, names:[answer.t,...answer.al].map(normalize)}));
  const exact = entries.find(entry => entry.names.includes(input));
  if (exact) return {type:'exact', answer:exact.answer};
  if (input.length < 4) return {type:'miss'};
  const threshold = input.length >= 9 ? 2 : 1;
  const candidates = entries.map(entry => ({answer:entry.answer, distance:Math.min(...entry.names.filter(name => name.length >= 4).map(name => distance(input,name)))})).filter(entry => entry.distance <= threshold).sort((a,b) => a.distance-b.distance);
  if (!candidates.length || candidates[0].distance === candidates[1]?.distance) return {type:'miss'};
  return {type:'suggestion', answer:candidates[0].answer};
}

export function scoreResults(results, game) {
  return results.reduce((sum,result) => sum + (result.answer ? game.tiers[result.answer.k].pts : 0), 0);
}

export function shareText(results, game, untimed, url, details={}) {
  return `${game.title}${details.mode==='unlimited'?' ∞':''}${details.number?` #${details.number}`:''} 🦐\n${scoreResults(results,game)}${untimed?' · untimed':''}\n\n${results.map(result => result.answer ? TIER_EMOJI[result.answer.k] : '⬛').join('')}${url?`\n\n${url}`:''}`;
}
