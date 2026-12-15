import { shortName, type MatchList, type MatchSummary } from '../lib/types.ts';

const when = (iso: string) =>
  new Date(iso).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function outcome(m: MatchSummary): string {
  if (m.status === 'live') return `En vivo · turno ${m.turns}`;
  if (m.status === 'stopped') return `Interrumpida en el turno ${m.turns}`;
  return m.winner === null ? 'Sin ganador' : `Ganó ${shortName(m.seats[m.winner])}`;
}

export function Sidebar({ list, selected, onSelect }: { list: MatchList; selected: string | null; onSelect: (id: string) => void }) {
  return (
    <aside className="sidebar">
      <h1>Hexisla</h1>
      <h2>Partidas</h2>
      <ul className="matches">
        {list.matches.map((m) => (
          <li key={m.id}>
            <button type="button" className={m.id === selected ? 'selected' : ''} onClick={() => onSelect(m.id)}>
              <span className={`outcome ${m.status}`}>{outcome(m)}</span>
              <span className="seats">{m.seats.map(shortName).join(' · ')}</span>
              <span className="date">{when(m.startedAt)}{m.substituted ? ' · sin ranking' : ''}</span>
            </button>
          </li>
        ))}
      </ul>
      <h2>Ranking</h2>
      {list.ranking.length === 0 ? (
        <p className="empty">Aparece al terminar una partida sin sustituciones de modelo.</p>
      ) : (
        <table>
          <thead>
            <tr><th>Jugador</th><th>G</th><th>PJ</th><th>Pts</th></tr>
          </thead>
          <tbody>
            {list.ranking.map((r) => (
              <tr key={r.player}>
                <td title={r.player}>{shortName(r.player)}</td>
                <td>{r.wins}</td>
                <td>{r.games}</td>
                <td>{r.points.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </aside>
  );
}
