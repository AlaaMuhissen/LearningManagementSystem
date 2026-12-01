import { useDrop } from 'react-dnd';
import CodeBlock from './CodeBlock';
import '../../styles/game.css';

/**
 * A numbered drop slot for exams. Unlike DragContainer it never says whether
 * a block is right, because in an exam the browser doesn't know the answer:
 * the server sends the blocks shuffled with random ids and grades the final order.
 */
export default function ExamDropSlot({ index, block, blocks, onPlace }) {
  const [{ isOver }, drop] = useDrop(() => ({
    accept: 'image',
    drop: (item) => {
      const dropped = blocks.find((b) => b.id === item.id);
      if (dropped) onPlace(index, dropped);
    },
    collect: (monitor) => ({ isOver: monitor.isOver() }),
  }), [index, blocks, onPlace]);

  let slotClass = 'drop-slot';
  if (!block) slotClass += ' slot-empty';
  if (isOver && !block) slotClass += ' slot-hover';

  return (
    <div ref={drop} className={slotClass}>
      <div className="slot-nub slot-nub-left" />
      <div className="slot-nub slot-nub-right" />
      {block ? (
        <CodeBlock id={block.id} value={block.value} />
      ) : (
        <div className="slot-placeholder">
          <span className="slot-number">{index + 1}</span>
        </div>
      )}
    </div>
  );
}
