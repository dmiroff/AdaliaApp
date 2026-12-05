// Older bot workers can stamp a combat reply with their startup time. Use the
// preceding input as its lower bound; keep genuine future delivery times.
export function normalizeGameHistory(snapshot) {
  let lastInputTime=0;
  const legacySources=[];
  const messages=[...snapshot.messages].sort((a,b)=>Number(a.id)-Number(b.id)).map(message=>{
    if(message.role==='user')lastInputTime=Math.max(lastInputTime,message.time);
    if(message.role==='bot'&&message.time<lastInputTime){
      legacySources.push(message.id);
      return {...message,time:lastInputTime,delivery_time:null};
    }
    return message;
  }).sort(compareDelivery);
  const lastBot=[...messages].reverse().find(message=>message.role==='bot');
  const lastKeyboard=[...messages].reverse().find(message=>message.role==='bot'&&message.keyboard&&!message.keyboard.inline);
  return {...snapshot,messages,legacySources,
    displayRevision:lastBot?.id||snapshot.revision,
    displayKeyboard:lastKeyboard?.keyboard||snapshot.keyboard,
    displayKeyboardSource:lastKeyboard?.id||snapshot.keyboard_source};
}

function isInlineKeyboard(keyboard) {
  if (typeof keyboard === 'string') {
    try {
      keyboard = JSON.parse(keyboard);
    } catch {
      return false;
    }
  }
  return Boolean(keyboard?.inline || keyboard?.inline_keyboard);
}

function compareDelivery(a, b) {
  if (a.delivery_time && b.delivery_time && a.delivery_time !== b.delivery_time) {
    return a.delivery_time < b.delivery_time ? -1 : 1;
  }
  return a.time - b.time || Number(a.id) - Number(b.id);
}

export function mergeGameSnapshot(previous, incoming) {
  if (!previous || !incoming.delta) return incoming;
  if (!incoming.messages.length) return {...previous, ...incoming, messages: previous.messages};
  const byId = new Map(previous.messages.map(message => [message.id, message]));
  for (const message of incoming.messages) byId.set(message.id, message);
  const messages = [...byId.values()].sort(compareDelivery).slice(-100);
  const newestFirst = [...messages].reverse();
  const lastBot = newestFirst.find(message => message.role === 'bot');
  const lastKeyboard = newestFirst.find(message =>
    message.role === 'bot' && message.keyboard != null && !isInlineKeyboard(message.keyboard));
  return {
    ...previous, ...incoming, messages,
    revision: lastBot?.id || '0',
    keyboard: lastKeyboard?.keyboard ?? null,
    keyboard_source: lastKeyboard?.id ?? null,
  };
}
