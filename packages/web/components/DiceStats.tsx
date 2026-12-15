const SUMS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
/** Ways two dice add up to each sum, out of 36. */
const ways = (sum: number) => 6 - Math.abs(sum - 7);

const BASE = 78;
const TOP = 12;
const x = (i: number) => 6 + i * 20;

/** How often each sum came up, against how often two fair dice would give it. */
export function DiceStats({ counts, last }: { counts: number[]; last: number | null }) {
  const rolls = counts.reduce((a, b) => a + b, 0);
  const expected = SUMS.map((s) => (rolls * ways(s)) / 36);
  const tallest = Math.max(1, ...counts, ...expected);
  const y = (n: number) => BASE - (n / tallest) * (BASE - TOP);

  return (
    <figure className="dice-stats">
      <figcaption>
        <b>{rolls} {rolls === 1 ? 'roll' : 'rolls'}</b>
        <span className="key-bar">rolled</span>
        <span className="key-line">expected</span>
      </figcaption>
      <svg viewBox="0 0 228 92" role="img" aria-label="Times each dice sum was rolled">
        {SUMS.map((s, i) => (
          <g key={s} className={s === last ? 'bar last' : 'bar'}>
            <title>{`${s}: rolled ${counts[i]}, expected ${expected[i].toFixed(1)}`}</title>
            <rect x={x(i)} y={TOP} width="16" height={BASE - TOP} fill="transparent" />
            <rect className="fill" x={x(i)} y={y(counts[i])} width="16" height={BASE - y(counts[i])} rx="2" />
            {counts[i] > 0 && <text x={x(i) + 8} y={y(counts[i]) - 3} className="times">{counts[i]}</text>}
            <text x={x(i) + 8} y="90">{s}</text>
          </g>
        ))}
        {rolls > 0 && <polyline className="expected" points={expected.map((n, i) => `${x(i) + 8},${y(n)}`).join(' ')} />}
      </svg>
    </figure>
  );
}
