type MessageId = { id: number };
export type ChatPage<T extends MessageId> = { messages: T[]; before: number | null; deletedIds?: number[] };

export function refreshChatHistory<T extends MessageId>(current: ChatPage<T>, incoming: ChatPage<T>): ChatPage<T> {
  if (!incoming.before || !current.messages.length) return incoming;

  const first = incoming.before;
  const lastLoaded = current.messages.at(-1)!.id;
  // If the new window moved beyond everything we have, let pagination fill the gap.
  if (first > lastLoaded) return incoming;

  const deleted = new Set(incoming.deletedIds);
  return {
    messages: [...current.messages.filter(message => message.id < first && !deleted.has(message.id)), ...incoming.messages],
    before: current.before === null ? null : Math.min(current.before, first),
  };
}

export function prependChatHistory<T extends MessageId>(current: ChatPage<T>, earlier: ChatPage<T>, cursor: number): ChatPage<T> {
  if (current.before !== cursor) return current;
  const byId = new Map(earlier.messages.map(message => [message.id, message]));
  for (const message of current.messages) byId.set(message.id, message);
  return { messages: [...byId.values()].sort((a, b) => a.id - b.id), before: earlier.before };
}
