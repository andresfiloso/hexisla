const PIPS = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
/** Cube rotation that brings each value to the front. */
const SHOW = ['', 'rotateY(-90deg)', 'rotateX(-90deg)', 'rotateX(90deg)', 'rotateY(90deg)', 'rotateY(180deg)'];

function Die({ value }: { value: number }) {
  return (
    <div className="die">
      <div className="cube" style={{ transform: SHOW[value - 1] }}>
        {PIPS.map((pips, face) => (
          <div key={face} className={`face face-${face + 1}`}>
            {Array.from({ length: 9 }, (_, i) => <i key={i} className={pips.includes(i) ? 'pip' : ''} />)}
          </div>
        ))}
      </div>
    </div>
  );
}

/** `rollId` changes on every new roll, which restarts the tumble. */
export function Dice({ dice, rollId, stale }: { dice: [number, number]; rollId: number; stale: boolean }) {
  return (
    <div key={rollId} className={stale ? 'dice-pair stale' : 'dice-pair'} aria-label={`Dice ${dice[0]} and ${dice[1]}`}>
      <Die value={dice[0]} />
      <Die value={dice[1]} />
      <b className="dice-total">{dice[0] + dice[1]}</b>
    </div>
  );
}
