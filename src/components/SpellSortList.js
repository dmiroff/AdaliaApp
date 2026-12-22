import React, { useRef, useState } from 'react';
import { elementName } from '../utils/spellBook';

export default function SpellSortList({ order, elementOf, disabled, onMove, renderSpell, compact = false, labelOf = key => key }) {
  const list = useRef(null);
  const drag = useRef(null);
  const [target, setTarget] = useState(null);

  const end = () => {
    drag.current = null;
    setTarget(null);
  };
  const drop = index => {
    if (!disabled && drag.current && index !== null) onMove(drag.current.key, index);
    end();
  };
  const rowAt = (x, y) => {
    const row = document.elementFromPoint(x, y)?.closest('[data-spell-index]');
    return row && list.current?.contains(row) ? Number(row.dataset.spellIndex) : null;
  };

  return (
    <div ref={list} className={compact ? 'spell-book-grid spell-book-grid--compact' : 'spell-book-grid'}>
      {order.map((key, index) => (
        <div
          key={key}
          data-spell-index={index}
          className={target === index ? 'spell-book-card spell-book-card--target' : 'spell-book-card'}
          draggable={!disabled}
          onDragStart={event => {
            if (disabled) return;
            drag.current = { key };
            event.dataTransfer.setData('text/plain', key);
            event.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={event => {
            if (disabled || !drag.current) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            setTarget(index);
          }}
          onDrop={event => {
            event.preventDefault();
            drop(index);
          }}
          onDragEnd={end}
        >
          <div className="spell-book-position">
            {!disabled && (
              <span
                className="spell-book-drag-handle"
                aria-hidden="true"
                onPointerDown={event => {
                  if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
                  drag.current = { key, pointer: event.pointerId };
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setTarget(index);
                }}
                onPointerMove={event => {
                  if (!drag.current || drag.current.pointer !== event.pointerId) return;
                  setTarget(rowAt(event.clientX, event.clientY));
                }}
                onPointerUp={event => {
                  if (drag.current && drag.current.pointer === event.pointerId) {
                    drop(rowAt(event.clientX, event.clientY));
                  }
                }}
                onLostPointerCapture={end}
              >⠿</span>
            )}
            {compact && <strong className="spell-book-spell-name">{labelOf(key)}</strong>}
            {elementOf && <span>{elementName(elementOf(key))}</span>}
            <label>
              Позиция
              <select
                aria-label={`Позиция: ${labelOf(key)}`}
                value={index}
                disabled={disabled}
                onChange={event => onMove(key, Number(event.target.value))}
              >
                {order.map((_, position) => <option key={position} value={position}>{position + 1}</option>)}
              </select>
            </label>
          </div>
          {!compact && (renderSpell ? renderSpell(key) : <h3>{key}</h3>)}
        </div>
      ))}
    </div>
  );
}
