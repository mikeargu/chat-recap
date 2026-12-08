import type { Card } from './model.js';

/** The text a screen reader gets for the canvas. */
export function describeCard(card: Card, hidden: boolean, hiddenLabel: string): string {
  if (hidden) return `${card.kicker}. ${hiddenLabel}`;
  const layout = card.layout;
  const body = layout.type === 'title' ? layout.title
    : layout.type === 'stat' ? [`${layout.value}${layout.suffix}`, layout.unit]
    : layout.type === 'quotes' ? layout.quotes.map(q => `${q.label}: ${q.text}`)
    : layout.type === 'awards' ? layout.items.map(item => `${item.name}: ${item.title}`)
    : layout.type === 'list' ? layout.items
    : layout.items.map(item => item.join(' '));
  return [card.kicker, ...body, card.line].join('. ');
}
