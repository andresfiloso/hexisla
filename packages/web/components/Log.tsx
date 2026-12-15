'use client';
import { useEffect, useRef } from 'react';
import { shortName, type Frame } from '../lib/types.ts';
import { SEAT_COLORS } from './theme.ts';

const ORIGIN: Record<string, string> = {
  plan: 'planificada',
  auto: 'automática',
  fallback: 'por defecto',
};

export function Log({ frames, cursor, seats, onSelect }: { frames: Frame[]; cursor: number; seats: string[]; onSelect: (i: number) => void }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  return (
    <ol className="log">
      {frames.slice(0, cursor + 1).map((f, i) => {
        if (f.seat === null || f.lines.length === 0) return null;
        const substitute = f.model && f.model !== seats[f.seat];
        return (
          <li key={i} className={i === cursor ? 'current' : ''}>
            <button type="button" onClick={() => onSelect(i)}>
              <span className="dot" style={{ background: SEAT_COLORS[f.seat] }} />
              <span>
                {f.lines.map((line, n) => <span key={n} className="line">{line}</span>)}
                {f.why && <span className="why">{f.why}</span>}
                {(ORIGIN[f.origin ?? ''] || substitute) && (
                  <span className="tag">{[ORIGIN[f.origin ?? ''], substitute && `juega ${shortName(f.model!)}`].filter(Boolean).join(' · ')}</span>
                )}
              </span>
            </button>
          </li>
        );
      })}
      <div ref={end} />
    </ol>
  );
}
