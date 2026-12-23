import { boardFromFen, pieceImage } from '../lib/chessUtils';

interface MiniBoardProps {
  fen: string;
  orientation?: 'white' | 'black';
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export function MiniBoard({ fen, orientation = 'white', size = 'sm', className = '' }: MiniBoardProps) {
  const board = boardFromFen(fen);
  if (orientation === 'black') {
    const cells: React.ReactNode[] = [];
    for (let displayRow = 0; displayRow < 8; displayRow++) {
      for (let displayCol = 0; displayCol < 8; displayCol++) {
        const rowIndex = 7 - displayRow;
        const colIndex = 7 - displayCol;
        const piece = board[rowIndex][colIndex];
        const light = (rowIndex + colIndex) % 2 === 0;
        cells.push(
          <span key={`${rowIndex}-${colIndex}`} className={light ? 'mini-light' : 'mini-dark'}>
            {piece && <img className="piece" src={pieceImage(piece)} alt="" draggable={false} />}
          </span>,
        );
      }
    }
    return (
      <div className={`miniboard miniboard--${size} ${className}`} aria-hidden="true">
        {cells}
      </div>
    );
  }
  return (
    <div className={`miniboard miniboard--${size} ${className}`} aria-hidden="true">
      {board.map((row, rowIndex) =>
        row.map((piece, colIndex) => {
          const light = (rowIndex + colIndex) % 2 === 0;
          return (
            <span key={`${rowIndex}-${colIndex}`} className={light ? 'mini-light' : 'mini-dark'}>
              {piece && <img className="piece" src={pieceImage(piece)} alt="" draggable={false} />}
            </span>
          );
        }),
      )}
    </div>
  );
}
