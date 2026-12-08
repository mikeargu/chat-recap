export type Kind = 'text' | 'audio' | 'sticker' | 'image' | 'video' | 'media' | 'deleted' | 'system';

export type GroupEvent = {
  type: 'join' | 'leave' | 'remove' | 'rename';
  who: string;
  name?: string;
};

export type Message = {
  id: number;
  /** Wall-clock time of the export, stored as if it were UTC. */
  at: number;
  author: string | null;
  kind: Kind;
  text: string;
  event?: GroupEvent;
};

/** An error whose message is safe and useful to show to the person. */
export class ChatError extends Error {}
