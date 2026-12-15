'use client';
import type { Board, Resource } from '@hexisla/engine';
import { useEffect, useRef, useState } from 'react';
import { flights, type Place } from '../lib/flights.ts';
import type { Frame } from '../lib/types.ts';
import { ResourceCard } from './Cards.tsx';
import type { Side } from './Seat.tsx';

/** Where things sit on the table, in the pixels it is laid out in. */
const BANK = { x: 135, y: 55 };
const SEAT: Record<Side, { x: number; y: number }> = {
  bottom: { x: 662, y: 790 },
  top: { x: 662, y: 50 },
  left: { x: 155, y: 390 },
  right: { x: 1170, y: 390 },
};
/** Cards shown per route: more would only hide one another. */
const MOST = 3;

interface Card {
  key: string;
  resource: Resource;
  from: { x: number; y: number };
  to: { x: number; y: number };
  delay: number;
}

interface Props {
  board: Board;
  frames: Frame[];
  index: number;
  sides: Side[];
  hexAt: (hex: number) => { x: number; y: number };
}

export function Flights({ board, frames, index, sides, hexAt }: Props) {
  const [cards, setCards] = useState<Card[]>([]);
  const shown = useRef(index);

  useEffect(() => {
    const step = index - shown.current;
    shown.current = index;
    if (step === 0) return;
    // Jumping along the timeline deals nothing.
    if (step < 0 || step > 3) return setCards([]);

    const point = (place: Place) => (place === 'bank' ? BANK : 'hex' in place ? hexAt(place.hex) : SEAT[sides[place.seat]]);
    const fresh: Card[] = [];
    for (let i = index - step + 1; i <= index; i++) {
      // Production waits for the dice to settle.
      const wait = !frames[i - 1].dice && frames[i].dice ? 0.7 : 0;
      flights(board, frames[i - 1], frames[i]).forEach((f, n) => {
        for (let c = 0; c < Math.min(f.count, MOST); c++) {
          fresh.push({ key: `${i}-${n}-${c}`, resource: f.resource, from: point(f.from), to: point(f.to), delay: wait + c * 0.12 + n * 0.05 });
        }
      });
    }
    setCards((old) => [...old, ...fresh]);
  }, [index, frames, board, sides, hexAt]);

  return cards.map((card) => (
    <span
      key={card.key}
      className="flight"
      style={{ '--from': `${card.from.x}px ${card.from.y}px`, '--to': `${card.to.x}px ${card.to.y}px`, animationDelay: `${card.delay}s` } as React.CSSProperties}
      // The card inside has its own animation, whose end bubbles up to here.
      onAnimationEnd={(e) => e.target === e.currentTarget && setCards((old) => old.filter((c) => c.key !== card.key))}
    >
      <ResourceCard resource={card.resource} />
    </span>
  ));
}
