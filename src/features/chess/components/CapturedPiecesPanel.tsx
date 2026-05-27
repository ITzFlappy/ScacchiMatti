import { PIECE_ICONS, PIECE_NAMES, type CapturedPieces } from '../types';

interface CapturedPiecesPanelProps {
  capturedPieces: CapturedPieces;
}

export function CapturedPiecesPanel({ capturedPieces }: CapturedPiecesPanelProps) {
  return (
    <section className="panel-section" aria-labelledby="captured-title">
      <div className="section-heading">
        <h2 id="captured-title">Catture</h2>
      </div>
      <div className="captured-grid">
        <span>Bianco</span>
        <CapturedLine pieces={capturedPieces.white} capturedColor="b" />
        <span>Nero</span>
        <CapturedLine pieces={capturedPieces.black} capturedColor="w" />
      </div>
    </section>
  );
}

function CapturedLine({
  capturedColor,
  pieces
}: {
  capturedColor: 'w' | 'b';
  pieces: CapturedPieces['white'];
}) {
  if (pieces.length === 0) {
    return <span className="muted">Nessuna</span>;
  }

  return (
    <span className="captured-line" aria-label={describeCapturedPieces(pieces, capturedColor)}>
      {pieces.map((piece, index) => (
        <span aria-hidden="true" key={`${piece}-${index}`}>
          {PIECE_ICONS[capturedColor][piece]}
        </span>
      ))}
    </span>
  );
}

function describeCapturedPieces(pieces: CapturedPieces['white'], capturedColor: 'w' | 'b') {
  const colorLabel = capturedColor === 'w' ? 'bianco' : 'nero';
  const pieceLabels = pieces.map((piece) => `${PIECE_NAMES[piece]} ${colorLabel}`);

  return `Pezzi catturati: ${pieceLabels.join(', ')}`;
}
