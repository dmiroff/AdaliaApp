import React, { useState } from 'react';
import { Alert, Button, Form, Modal, Spinner } from 'react-bootstrap';

const formatCount = value => Number(value || 0).toLocaleString('ru-RU');

export const depositLimit = item => {
  const count = Number(item?.count);
  const limit = Number(item?.max_quantity);
  if (!Number.isSafeInteger(count) || !Number.isSafeInteger(limit)) return 0;
  return Math.max(0, Math.min(count, limit));
};

export const validDepositQuantity = (quantity, item) => {
  const amount = Number(quantity);
  return /^\d+$/.test(String(quantity)) && Number.isSafeInteger(amount) && amount >= 1 && amount <= depositLimit(item);
};

export default function SettlementDepositModal({category, items, capacity, canDeposit, blockedReason, loading, error,
                                              onClose, onDeposit, getResourceName}) {
  const [selectedId, setSelectedId] = useState(() => {
    const first = items.find(item => depositLimit(item) > 0) || items[0];
    return first ? String(first.item_id) : '';
  });
  const [quantity, setQuantity] = useState('1');
  const selected = items.find(item => String(item.item_id) === selectedId);
  const maximum = depositLimit(selected);
  const construction = category === 'construction';
  const free = Math.max(0, Number(capacity.capacity) - Number(capacity.used));
  const valid = validDepositQuantity(quantity, selected);
  const disabled = loading || !canDeposit || !selected || maximum === 0;
  const choose = event => {
    setSelectedId(event.target.value);
    setQuantity('1');
  };
  const submit = event => {
    event.preventDefault();
    if (!disabled && valid) onDeposit(String(selected.item_id), Number(quantity));
  };

  return (
    <Modal show onHide={onClose} centered backdrop="static" keyboard={!loading} className="fantasy-modal">
      <Modal.Header closeButton={!loading} className="fantasy-card-header fantasy-card-header-success">
        <Modal.Title className="fantasy-text-gold">
          {construction ? 'Сложить строительные материалы' : 'Сложить шкуры и кожу'}
        </Modal.Title>
      </Modal.Header>
      <Form onSubmit={submit} noValidate>
        <Modal.Body className="fantasy-card">
          {error && <Alert variant="danger" role="alert">{error}</Alert>}
          {blockedReason && <Alert variant="warning">{blockedReason}</Alert>}
          {construction ? (
            <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
              <span className="fantasy-text-muted">Свободно на складе</span>
              <strong className="fantasy-text-dark">{formatCount(free)} шт.</strong>
            </div>
          ) : (
            <p className="fantasy-text-muted mb-3">Шкуры поступают в запас кожи и не занимают места для стройматериалов.</p>
          )}
          <Form.Group controlId="settlement-deposit-item" className="mb-3">
            <Form.Label>Ресурс из инвентаря</Form.Label>
            <Form.Select value={selected ? selectedId : ''} onChange={choose} disabled={loading || !canDeposit || !items.length}>
              <option value="">Выберите ресурс</option>
              {items.map(item => (
                <option key={item.item_id} value={String(item.item_id)}>
                  {item.name} — {formatCount(item.count)} шт.
                </option>
              ))}
            </Form.Select>
          </Form.Group>
          {selected ? (
            <>
              <div className="d-flex flex-wrap justify-content-between gap-2 mb-3">
                <span>В инвентаре <strong>{formatCount(selected.count)} шт.</strong></span>
                <span>Можно сложить <strong>{formatCount(maximum)} шт.</strong></span>
              </div>
              {!construction && selected.target_id && (
                <p className="mb-3 fantasy-text-muted">В запас кожи поступит {getResourceName(selected.target_id)}.</p>
              )}
              {maximum === 0 && <Alert variant="warning">{construction ? 'На складе нет свободного места для этого ресурса.' : 'Сейчас этот ресурс недоступен для вклада.'}</Alert>}
              {maximum < Number(selected.count) && maximum > 0 && (
                <p className="small fantasy-text-muted">Можно сложить только {formatCount(maximum)} шт. из-за вместимости склада.</p>
              )}
              <Form.Group controlId="settlement-deposit-quantity" className="mb-3">
                <Form.Label>Количество</Form.Label>
                <div className="d-flex align-items-stretch gap-2 flex-wrap">
                  <Form.Control type="number" inputMode="numeric" min={1} max={Math.max(1, maximum)} step={1}
                    value={quantity} onChange={event => setQuantity(event.target.value)} disabled={disabled}
                    isInvalid={!disabled && !valid} style={{width: '7rem', flex: '1 1 7rem'}} />
                  <Button type="button" variant="outline-secondary" className="fantasy-btn"
                    onClick={() => setQuantity(String(maximum))} disabled={disabled || Number(quantity) === maximum}>
                    {maximum < Number(selected.count) ? 'Сколько поместится' : 'Всё выбранное'}
                  </Button>
                </div>
                {!disabled && !valid && <div className="invalid-feedback d-block">Введите целое число от 1 до {formatCount(maximum)}.</div>}
              </Form.Group>
              {valid && construction && <div className="small fantasy-text-muted">После вклада свободно {formatCount(Math.max(0, free - Number(quantity)))} шт.</div>}
            </>
          ) : (
            <Alert variant="info">{items.length ? 'Выберите другой доступный ресурс.' : 'В инвентаре нет доступных ресурсов этого вида.'}</Alert>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading} className="fantasy-btn">
            Отмена
          </Button>
          <Button type="submit" variant="success" className="fantasy-btn" disabled={disabled || !valid}>
            {loading ? <><Spinner animation="border" size="sm" className="me-2" />Перенос…</> : `Сложить${valid ? ` ${formatCount(quantity)} шт.` : ''}`}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
