import { DndProvider, useDragLayer } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { TouchBackend } from 'react-dnd-touch-backend';
import '../../styles/game.css';

// The HTML5 backend only understands mouse drag events, so on phones and
// tablets nothing could be dragged. Touch devices get the touch backend
// (which also accepts a mouse, for laptops with touchscreens).
const isTouchDevice =
  typeof window !== 'undefined' &&
  ('ontouchstart' in window || navigator.maxTouchPoints > 0);

const touchOptions = { enableMouseEvents: true };

// The touch backend draws nothing under the finger while dragging,
// so show a copy of the block that follows it.
function TouchDragPreview() {
  const { isDragging, item, offset } = useDragLayer((monitor) => ({
    isDragging: monitor.isDragging(),
    item: monitor.getItem(),
    offset: monitor.getSourceClientOffset(),
  }));

  if (!isDragging || !offset || !item) return null;

  return (
    <div
      className="touch-drag-preview"
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
    >
      <div className="code-block">
        <span className="block-text">{item.value}</span>
      </div>
    </div>
  );
}

export default function GameDndProvider({ children }) {
  if (!isTouchDevice) {
    return <DndProvider backend={HTML5Backend}>{children}</DndProvider>;
  }
  return (
    <DndProvider backend={TouchBackend} options={touchOptions}>
      {children}
      <TouchDragPreview />
    </DndProvider>
  );
}
