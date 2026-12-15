'use client';
import { useEffect, useState } from 'react';
import { shortName, type MatchData, type MatchList } from '../lib/types.ts';
import { Board } from './Board.tsx';
import { Log } from './Log.tsx';
import { PlayerCard } from './PlayerCard.tsx';
import { Sidebar } from './Sidebar.tsx';

const POLL_MS = 2000;
const SPEEDS = [1, 4, 16];

async function get<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

export function Viewer() {
  const [list, setList] = useState<MatchList>({ matches: [], ranking: [] });
  const [chosen, setChosen] = useState<string | null>(null);
  const [match, setMatch] = useState<MatchData | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Null follows the newest move. */
  const [cursor, setCursor] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(SPEEDS[1]);

  // Without an explicit choice, show the live match, or else the latest one.
  const id = chosen ?? list.matches.find((m) => m.status === 'live')?.id ?? list.matches[0]?.id ?? null;

  useEffect(() => {
    const load = () => get<MatchList>('/api/matches').then(setList, () => {});
    load();
    const timer = setInterval(load, POLL_MS * 2);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!id) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let data: MatchData | null = null;
    setMatch(null);
    setError(null);
    const load = async () => {
      try {
        const next: MatchData = await get(`/api/matches/${id}?from=${data?.frames.length ?? 0}`);
        if (stopped) return;
        data = { ...next, frames: [...(data?.frames ?? []), ...next.frames] };
        setMatch(data);
        setError(null);
      } catch (cause) {
        if (!stopped) setError((cause as Error).message);
      }
      if (!stopped && (!data || data.summary.status === 'live')) timer = setTimeout(load, POLL_MS);
    };
    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id]);

  const last = (match?.frames.length ?? 1) - 1;
  const index = Math.min(cursor ?? last, last);

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      setCursor(null);
      return;
    }
    const timer = setTimeout(() => setCursor(index + 1), 1000 / speed);
    return () => clearTimeout(timer);
  }, [playing, index, last, speed]);

  const select = (next: string) => {
    setChosen(next);
    setCursor(null);
    setPlaying(false);
  };
  const seek = (i: number) => {
    setPlaying(false);
    setCursor(i >= last ? null : i);
  };

  const frame = match?.frames[index];
  const live = match?.summary.status === 'live';

  return (
    <main className="layout">
      <Sidebar list={list} selected={id} onSelect={select} />
      {match && frame ? (
        <>
          <section className="table">
            <div className="status">
              <span>Turno {frame.turn}</span>
              {frame.dice && <span className="dice">{frame.dice[0]} + {frame.dice[1]} = <b>{frame.dice[0] + frame.dice[1]}</b></span>}
              <span>
                {frame.winner !== null
                  ? `Ganó ${shortName(match.summary.seats[frame.winner])}`
                  : live && index === last && frame.actor !== null
                    ? `Pensando: ${shortName(match.summary.seats[frame.actor])}`
                    : ''}
              </span>
              {live && <span className="badge">EN VIVO</span>}
            </div>
            <Board board={match.board} frame={frame} />
            <div className="controls">
              <button type="button" onClick={() => { if (index >= last) setCursor(0); setPlaying(!playing); }}>
                {playing ? 'Pausa' : 'Reproducir'}
              </button>
              <input type="range" min={0} max={last} value={index} onChange={(e) => seek(Number(e.target.value))} aria-label="Jugada" />
              <span className="count">{index}/{last}</span>
              <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Velocidad">
                {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
              </select>
              <button type="button" onClick={() => seek(last)}>{live ? 'Ir al vivo' : 'Final'}</button>
            </div>
            <div className="players">
              {match.summary.seats.map((model, seat) => <PlayerCard key={seat} seat={seat} model={model} frame={frame} />)}
            </div>
          </section>
          <Log frames={match.frames} cursor={index} seats={match.summary.seats} onSelect={seek} />
        </>
      ) : (
        <section className="table empty">
          {error ?? (id ? 'Cargando…' : 'Todavía no hay partidas. Corré pnpm arena o pnpm match --record.')}
        </section>
      )}
    </main>
  );
}
