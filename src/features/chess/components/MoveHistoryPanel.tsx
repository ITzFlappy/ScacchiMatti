import type { MoveHistory } from '../types';

interface MoveHistoryPanelProps {
  moves: MoveHistory;
}

export function MoveHistoryPanel({ moves }: MoveHistoryPanelProps) {
  const rows = [];

  for (let index = 0; index < moves.length; index += 2) {
    rows.push({
      number: index / 2 + 1,
      white: moves[index],
      black: moves[index + 1]
    });
  }

  return (
    <section className="panel-section moves-section" aria-labelledby="moves-title">
      <div className="section-heading">
        <h2 id="moves-title">Mosse</h2>
      </div>
      {rows.length === 0 ? (
        <p className="empty-state">Nessuna mossa</p>
      ) : (
        <ol className="move-list">
          {rows.map((row) => (
            <li key={row.number} className="move-row">
              <span className="move-number">{row.number}.</span>
              <span>{row.white?.san ?? ''}</span>
              <span>{row.black?.san ?? ''}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
