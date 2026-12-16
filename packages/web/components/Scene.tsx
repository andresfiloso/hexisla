'use client';
import type { Board as BoardData } from '@hexisla/engine';
import { useCallback, useEffect, useRef, useState } from 'react';
import { lastRoll, rollCounts } from '../lib/cues.ts';
import { seatTimes } from '../lib/timing.ts';
import { tradeView } from '../lib/trade.ts';
import type { Frame } from '../lib/types.ts';
import { Board, HEX } from './Board.tsx';
import { ResourceCard } from './Cards.tsx';
import { Dice } from './Dice.tsx';
import { DiceStats } from './DiceStats.tsx';
import { Flights } from './Flights.tsx';
import { Seat, type Side } from './Seat.tsx';
import { RESOURCE_ORDER } from './theme.ts';
import { TradeOffer } from './TradeOffer.tsx';

/** The table is laid out at this size and scaled to whatever room there is. */
const WIDTH = 1360;
const HEIGHT = 880;
const BANK_PER_RESOURCE = 19;
/** The island's box on the table and the board drawing inside it; keep in step with the CSS and Board. */
const ISLAND = { left: 312, top: 118, width: 700, height: 596 };
const VIEW = { x: -310, y: -290, width: 620, height: 590 };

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
  const trade = tradeView(frames, index);
  const times = seatTimes(frames, index, seats.length);

  const hexAt = useCallback(
    (id: number) => {
      const { q, r } = board.hexes[id];
      const zoom = Math.min(ISLAND.width / VIEW.width, ISLAND.height / VIEW.height);
      // Same projection as the board drawing, which SVG centres inside its box.
      const x = (2 * q + r) * ((Math.sqrt(3) * HEX) / 2);
      const y = 3 * r * (HEX / 2);
      return {
        x: ISLAND.left + (ISLAND.width - VIEW.width * zoom) / 2 + (x - VIEW.x) * zoom,
        y: ISLAND.top + (ISLAND.height - VIEW.height * zoom) / 2 + (y - VIEW.y) * zoom,
      };
    },
    [board],
  );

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
            <Board board={board} frame={frame} rolled={roll?.at === index ? roll.dice[0] + roll.dice[1] : null} />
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
          <DiceStats counts={rollCounts(frames, index)} last={frame.dice ? frame.dice[0] + frame.dice[1] : null} />
          {seats.map((model, seat) => (
            <Seat key={seat} seat={seat} side={SIDES[seats.length][seat]} model={model} frame={frame} time={times[seat]} />
          ))}
          {trade && <TradeOffer trade={trade} seats={seats} />}
          <Flights board={board} frames={frames} index={index} sides={SIDES[seats.length]} hexAt={hexAt} />
        </div>
      </div>
    </div>
  );
}
