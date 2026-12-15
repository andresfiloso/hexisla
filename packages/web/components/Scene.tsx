'use client';
import type { Board as BoardData } from '@hexisla/engine';
import { useEffect, useRef, useState } from 'react';
import { lastRoll } from '../lib/cues.ts';
import type { Frame } from '../lib/types.ts';
import { Board } from './Board.tsx';
import { ResourceCard } from './Cards.tsx';
import { Dice } from './Dice.tsx';
import { Seat, type Side } from './Seat.tsx';
import { RESOURCE_ORDER } from './theme.ts';

/** The table is laid out at this size and scaled to whatever room there is. */
const WIDTH = 1360;
const HEIGHT = 880;
const BANK_PER_RESOURCE = 19;

/** Clockwise from the near side, in turn order. */
const SIDES: Record<number, Side[]> = {
  3: ['bottom', 'left', 'right'],
  4: ['bottom', 'left', 'top', 'right'],
};

export function Scene({ board, seats, frames, index }: { board: BoardData; seats: string[]; frames: Frame[]; index: number }) {
  const room = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const frame = frames[index];
  const roll = lastRoll(frames, index);

  useEffect(() => {
    const element = room.current!;
    const fit = () => setScale(Math.min(element.clientWidth / WIDTH, element.clientHeight / HEIGHT));
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    fit();
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={room} className="room">
      <div className="scaler" style={{ width: WIDTH, height: HEIGHT, transform: `translate(-50%, -50%) scale(${scale})` }}>
        <div className="tabletop">
          <div className="island">
            <Board board={board} frame={frame} />
          </div>
          <div className="bank" title="Bank">
            {RESOURCE_ORDER.map((r) => (
              <span key={r}>
                <ResourceCard resource={r} />
                <b>{BANK_PER_RESOURCE - frame.players.reduce((n, p) => n + p.resources[r], 0)}</b>
              </span>
            ))}
            <small>bank</small>
          </div>
          {roll && <Dice dice={roll.dice} rollId={roll.at} stale={!frame.dice} />}
          {seats.map((model, seat) => (
            <Seat key={seat} seat={seat} side={SIDES[seats.length][seat]} model={model} frame={frame} />
          ))}
        </div>
      </div>
    </div>
  );
}
