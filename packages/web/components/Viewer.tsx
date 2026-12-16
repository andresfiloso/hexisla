'use client';
import { useEffect, useRef, useState } from 'react';
import { cues } from '../lib/cues.ts';
import { hold } from '../lib/pace.ts';
import { duration, shortName, type MatchData, type MatchList } from '../lib/types.ts';
import { Hand } from './Hand.tsx';
import { Log } from './Log.tsx';
import { Scene } from './Scene.tsx';
import { Sidebar } from './Sidebar.tsx';
import { play, unlockAudio } from './sound.ts';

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
  const [speed, setSpeed] = useState(SPEEDS[0]);
  const [sound, setSound] = useState(true);
  const [panel, setPanel] = useState<'matches' | 'log' | null>(null);
  const heard = useRef<{ id: string; index: number } | null>(null);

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
    const timer = setTimeout(() => setCursor(index + 1), hold(match!.frames, index) / speed);
    return () => clearTimeout(timer);
  }, [playing, index, last, speed, match]);

  useEffect(() => {
    window.addEventListener('pointerdown', unlockAudio);
    return () => window.removeEventListener('pointerdown', unlockAudio);
  }, []);

  // Only single steps are heard: jumping along the timeline stays quiet.
  useEffect(() => {
    if (!match || index < 0) return;
    const before = heard.current;
    heard.current = { id: match.summary.id, index };
    const step = before?.id === match.summary.id ? index - before.index : 0;
    if (sound && step > 0 && step <= 3) {
      for (let i = before!.index + 1; i <= index; i++) play(cues(match.frames[i - 1], match.frames[i]));
    }
  }, [match, index, sound]);

  const select = (next: string) => {
    setPanel(null);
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
  const thinking = match?.frames.slice(0, index + 1).reduce((sum, f) => sum + (f.ms ?? 0), 0) ?? 0;

  const toggle = (name: 'matches' | 'log') => setPanel(panel === name ? null : name);

  return (
    <main className="stage">
      <header className="status">
        <button type="button" aria-pressed={panel === 'matches'} onClick={() => toggle('matches')}>Matches</button>
        <h1>Hexisla</h1>
        {frame && match && (
          <>
            <span>Turn {frame.turn}</span>
            {thinking > 0 && <span title="Time spent deciding, all players">⏱ {duration(thinking)}</span>}
            <span className="thinking">
              {frame.winner !== null
                ? `${shortName(match.summary.seats[frame.winner])} won`
                : live && index === last && frame.actor !== null
                  ? `Thinking: ${shortName(match.summary.seats[frame.actor])}`
                  : ''}
            </span>
          </>
        )}
        <span className="spacer" />
        {live && <span className="badge">LIVE</span>}
        <button type="button" aria-pressed={sound} onClick={() => setSound(!sound)}>{sound ? 'Sound on' : 'Sound off'}</button>
        <button type="button" aria-pressed={panel === 'log'} onClick={() => toggle('log')}>Log</button>
      </header>

      <div className="middle">
        {panel === 'matches' && <Sidebar list={list} selected={id} onSelect={select} />}
        {match && frame ? (
          <Scene board={match.board} seats={match.summary.seats} frames={match.frames} index={index} />
        ) : (
          <div className="room empty">{error ?? (id ? 'Loading…' : 'No matches yet. Run pnpm arena or pnpm match --record.')}</div>
        )}
        {panel === 'log' && match && <Log frames={match.frames} cursor={index} seats={match.summary.seats} onSelect={seek} />}
      </div>

      {match && frame && (
        <>
          <Hand seats={match.summary.seats} frame={frame} />
          <div className="controls">
            <button type="button" onClick={() => { if (index >= last) setCursor(0); setPlaying(!playing); }}>
              {playing ? 'Pause' : 'Play'}
            </button>
            <input type="range" min={0} max={last} value={index} onChange={(e) => seek(Number(e.target.value))} aria-label="Move" />
            <span className="count">{index}/{last}</span>
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Speed">
              {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
            </select>
            <button type="button" onClick={() => seek(last)}>{live ? 'Go live' : 'End'}</button>
          </div>
        </>
      )}
    </main>
  );
}
