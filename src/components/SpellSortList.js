import React, { useLayoutEffect, useRef, useState } from 'react';
import { elementName, moveSpell } from '../utils/spellBook';

export default function SpellSortList({ order, elementOf, disabled, onMove, renderSpell, compact = false, labelOf = key => key }) {
  const list = useRef(null);
  const drag = useRef(null);
  const [preview, setPreview] = useState(null);
  const positions = useRef(new Map());
  const displayed = preview ? moveSpell(order, preview.key, preview.index) : order;
  const indices = new Map(displayed.map((key, index) => [key, index]));

  useLayoutEffect(() => {
    const next = new Map();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    for (const card of list.current.children) {
      const key = card.dataset.spellKey;
      const previous = positions.current.get(key);
      const left = card.offsetLeft;
      const top = card.offsetTop;
      next.set(key, {left, top});
      if (!previous || reduced || !card.animate) continue;
      const dx = previous.left - left;
      const dy = previous.top - top;
      if (dx || dy) {
        card.animate([{transform: `translate(${dx}px, ${dy}px)`}, {transform: 'none'}],
          {duration: 180, easing: 'ease-out'});
      }
    }
    positions.current = next;
  }, [displayed]);

  const end = () => {
    drag.current = null;
    setPreview(null);
  };
  useLayoutEffect(() => {
    if (disabled || (drag.current && !order.includes(drag.current.key))) end();
  }, [disabled, order]);

  const begin = (key, index, pointer) => {
    const bounds = list.current.getBoundingClientRect();
    const slots = Array.from(list.current.children, card => {
      const rect = card.getBoundingClientRect();
      return {x: rect.left - bounds.left + rect.width / 2, y: rect.top - bounds.top + rect.height / 2};
    });
    drag.current = {key, pointer, slots};
    setPreview({key, index});
  };
  const highlight = index => {
    if (index !== null && drag.current) {
      const key = drag.current.key;
      setPreview(current => current?.index === index ? current : {key, index});
    }
  };
  const drop = index => {
    if (!disabled && drag.current && index !== null && order.indexOf(drag.current.key) !== index) {
      onMove(drag.current.key, index);
    }
    end();
  };
  const rowAt = (x, y) => {
    const bounds = list.current.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return null;
    // Keep the original slots under the pointer while cards move around them.
    let nearest = null;
    let distance = Infinity;
    drag.current.slots.forEach((slot, index) => {
      const current = Math.hypot(x - bounds.left - slot.x, y - bounds.top - slot.y);
      if (current < distance) {
        distance = current;
        nearest = index;
      }
    });
    return nearest;
  };

  return (
    <div ref={list} className={compact ? 'spell-book-grid spell-book-grid--compact' : 'spell-book-grid'}>
      {order.map((key, index) => {
        const position = indices.get(key);
        return (
          <div
            key={key}
            data-spell-key={key}
            data-spell-index={position}
            style={{order: position}}
            className={preview?.key === key ? 'spell-book-card spell-book-card--target' : 'spell-book-card'}
            draggable={!disabled}
            onDragStart={event => {
              if (disabled) return;
              begin(key, index);
              event.dataTransfer.setData('text/plain', key);
              event.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={event => {
              if (disabled || !drag.current) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              highlight(rowAt(event.clientX, event.clientY) ?? position);
            }}
            onDrop={event => {
              if (!drag.current) return;
              event.preventDefault();
              drop(rowAt(event.clientX, event.clientY) ?? preview?.index ?? position);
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
                    begin(key, index, event.pointerId);
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerMove={event => {
                    if (!drag.current || drag.current.pointer !== event.pointerId) return;
                    highlight(rowAt(event.clientX, event.clientY));
                  }}
                  onPointerUp={event => {
                    if (drag.current && drag.current.pointer === event.pointerId) {
                      drop(rowAt(event.clientX, event.clientY));
                    }
                  }}
                  onPointerCancel={end}
                  onLostPointerCapture={end}
                >⠿</span>
              )}
              {compact && <strong className="spell-book-spell-name">{labelOf(key)}</strong>}
              {elementOf && <span>{elementName(elementOf(key))}</span>}
              <label>
                Позиция
                <select
                  aria-label={`Позиция: ${labelOf(key)}`}
                  value={position}
                  disabled={disabled}
                  onChange={event => onMove(key, Number(event.target.value))}
                >
                  {order.map((_, position) => <option key={position} value={position}>{position + 1}</option>)}
                </select>
              </label>
            </div>
            {!compact && (renderSpell ? renderSpell(key) : <h3>{key}</h3>)}
          </div>
        );
      })}
    </div>
  );
}
