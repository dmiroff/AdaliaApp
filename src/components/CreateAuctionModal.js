// src/components/CreateAuctionModal.js
import { useState, useEffect, useRef } from "react";
import { Modal, Button, Form, Row, Col, Alert, Card } from "react-bootstrap";
import { fetchAuctionQuote } from '../http/auction';
import { auctionRemainingSeconds, estimateLegacyAuctionQuote, formatAuctionRemaining, formatAuctionTime,
  isAuctionQuote, millisecondsUntilMoscowMidnight, parseAuctionTime } from '../utils/auctionTime';

const DURATIONS = [
  { hours: 24, label: '1 календарный день' },
  { hours: 48, label: '2 календарных дня' },
  { hours: 72, label: '3 календарных дня' },
  { hours: 168, label: '7 календарных дней' },
];
const QUOTE_CHANGED = 'Дата завершения изменилась. Проверьте новый срок и подтвердите размещение ещё раз.';
const readClock = () => ({ wall: Date.now(), monotonic: performance.now() });

const errorMessage = (error, fallback) => {
  const detail = error?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (typeof detail?.message === 'string') return detail.message;
  if (!error?.response && typeof error?.auctionMessage === 'string') return error.auctionMessage;
  return fallback;
};

const CreateAuctionModal = ({ show, onHide, onCreate, playerData, inventoryItems }) => {
  const [selectedItem, setSelectedItem] = useState(null);
  const [formData, setFormData] = useState({
    start_price: "",
    price_step: "",
    buyout_price: "",
    duration_hours: 24
  });
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [filteredItems, setFilteredItems] = useState([]);
  const [quoteState, setQuoteState] = useState({ status: 'idle' });
  const [quoteRefresh, setQuoteRefresh] = useState(0);
  const [quoteNotice, setQuoteNotice] = useState('');
  const [clockNow, setClockNow] = useState(readClock);
  const quoteRequest = useRef(0);
  const previousQuote = useRef(null);

  const durationHours = formData.duration_hours;
  const quoteStatus = quoteState.durationHours === durationHours ? quoteState.status : 'loading';
  const quote = quoteStatus === 'ready' ? quoteState.quote : null;
  const legacyQuote = quoteStatus === 'legacy';
  const displayedQuote = quote || (legacyQuote ? estimateLegacyAuctionQuote(durationHours, clockNow.wall) : null);
  const remaining = displayedQuote ? auctionRemainingSeconds(displayedQuote,
    quote ? clockNow.monotonic - quoteState.receivedAt : 0) : 0;
  const shorterLease = displayedQuote && (displayedQuote.shorter_than_paid_days || remaining < displayedQuote.paid_days * 86400);
  const canPublish = Boolean(displayedQuote && remaining > 0);
  const commission = displayedQuote?.commission ?? null;
  const formattedEnd = displayedQuote && formatAuctionTime(displayedQuote.end_time);

  // Используем переданные данные через пропсы
  const playerMoney = playerData?.money || 0;

  // Сбрасываем состояние при открытии
  useEffect(() => {
    if (show) {
      setSelectedItem(null);
      setFormData({
        start_price: "",
        price_step: "",
        buyout_price: "",
        duration_hours: 24
      });
      setError("");
      setQuoteNotice('');
      setSearchQuery("");
      setLoading(false);
    }
  }, [show]);

  useEffect(() => {
    if (!show) {
      previousQuote.current = null;
      setQuoteState({ status: 'idle' });
      return;
    }
    const request = ++quoteRequest.current;
    setQuoteState({ status: 'loading', durationHours });
    fetchAuctionQuote(durationHours).then(result => {
      if (request !== quoteRequest.current) return;
      if (!isAuctionQuote(result, durationHours)) {
        setQuoteState({ status: 'error', durationHours, message: 'Сервер вернул некорректный срок аукциона.' });
        return;
      }
      if (previousQuote.current?.duration_hours === durationHours &&
          previousQuote.current.end_time !== result.end_time) {
        setQuoteNotice(QUOTE_CHANGED);
      }
      previousQuote.current = result;
      const received = readClock();
      setClockNow(received);
      setQuoteState({ status: 'ready', durationHours, quote: result, receivedAt: received.monotonic });
    }).catch(error => {
      if (request !== quoteRequest.current) return;
      if ([404, 405, 501].includes(error.response?.status)) {
        // A rolling deployment may temporarily serve the older auction API.
        previousQuote.current = null;
        setClockNow(readClock());
        setQuoteState({ status: 'legacy', durationHours });
        return;
      }
      setQuoteState({ status: 'error', durationHours,
        message: errorMessage(error, 'Не удалось уточнить срок аукциона.') });
    });
    return () => {
      if (quoteRequest.current === request) quoteRequest.current += 1;
    };
  }, [show, durationHours, quoteRefresh]);

  useEffect(() => {
    if (!show || (!quote && !legacyQuote)) return;
    const serverMidnight = millisecondsUntilMoscowMidnight(quote ? parseAuctionTime(quote.server_time).getTime() : Date.now());
    const localElapsed = quote ? Math.max(0, performance.now() - quoteState.receivedAt) : 0;
    const timer = setTimeout(() => setQuoteRefresh(value => value + 1), Math.max(0, serverMidnight - localElapsed) + 200);
    return () => clearTimeout(timer);
  }, [show, quote, legacyQuote, quoteState.receivedAt]);

  useEffect(() => {
    if (!show || (!quote && !legacyQuote)) return;
    const timer = setInterval(() => setClockNow(readClock()), 15000);
    return () => clearInterval(timer);
  }, [show, quote, legacyQuote]);

  // Фильтрация по поиску
  useEffect(() => {
    if (searchQuery) {
      const filtered = (inventoryItems || []).filter(item =>
        item.name && item.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
      setFilteredItems(filtered);
    } else {
      setFilteredItems(inventoryItems || []);
    }
  }, [searchQuery, inventoryItems]);

  // Устанавливаем цены при выборе предмета
  useEffect(() => {
    if (selectedItem && selectedItem.value) {
      const itemValue = selectedItem.value;
      const basePrice = Math.round(itemValue / 2); // 50% от цены предмета
      const stepPrice = Math.round(itemValue * 0.1); // 10% от цены предмета
      
      setFormData(prev => ({
        ...prev,
        start_price: basePrice.toString(),
        price_step: stepPrice.toString(),
        buyout_price: itemValue.toString()
      }));
    }
  }, [selectedItem]);

  const handleCreate = async () => {
    if (!selectedItem) {
      setError("Выберите предмет для выставления");
      return;
    }

    // Преобразуем пустые строки в 0
    const startPrice = Number(formData.start_price) || 0;
    const priceStep = Number(formData.price_step) || 0;
    const buyoutPrice = Number(formData.buyout_price) || 0;

    if (startPrice <= 0 || priceStep <= 0) {
      setError("Цена и шаг ставки должны быть больше 0");
      return;
    }

    if (buyoutPrice > 0 && buyoutPrice <= startPrice) {
      setError("Цена выкупа должна быть больше стартовой цены");
      return;
    }

    if (!canPublish || commission === null) {
      setError('Сначала необходимо уточнить срок завершения аукциона.');
      return;
    }
    if (playerMoney < commission) {
      setError(`Недостаточно монет для оплаты комиссии: ${commission} 🌕`);
      return;
    }

    setError('');
    setLoading(true);
    try {
      const lotData = {
        item_id: selectedItem.id,
        name: selectedItem.name,
        start_price: startPrice,
        price_step: priceStep,
        buyout_price: buyoutPrice,
        duration_hours: durationHours,
        ...(quote && { expected_end_time: quote.end_time }),
      };

      await onCreate(lotData);
    } catch (error) {
      if (error.response?.status === 409) {
        const detail = error.response.data?.detail;
        if (isAuctionQuote(detail?.quote, durationHours)) {
          // Invalidate any concurrently loading quote before accepting the
          // server's authoritative replacement. Keep the item and all prices.
          quoteRequest.current += 1;
          previousQuote.current = detail.quote;
          const received = readClock();
          setClockNow(received);
          setQuoteState({ status: 'ready', durationHours, quote: detail.quote, receivedAt: received.monotonic });
          setQuoteNotice(errorMessage(error, QUOTE_CHANGED));
          return;
        }
        setQuoteNotice(errorMessage(error, QUOTE_CHANGED));
        setQuoteState({ status: 'loading', durationHours });
        setQuoteRefresh(value => value + 1);
        return;
      }
      setError(errorMessage(error, 'Ошибка при создании лота'));
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field, value) => {
    // Разрешаем пустую строку или числовые значения
    if (value === "" || /^\d*\.?\d*$/.test(value)) {
      setFormData(prev => ({
        ...prev,
        [field]: value
      }));
    }
  };

  const getItemType = (item) => {
    const typeMap = {
      'head': 'Шлем',
      'cloak': 'Плащ',
      'breast_armor': 'Доспех',
      'arm_armor': 'Наручи',
      'gloves': 'Перчатки',
      'belt': 'Пояс',
      'leg_armor': 'Поножи',
      'boots': 'Обувь',
      'necklace': 'Амулет',
      'ring': 'Кольцо',
      'right_hand': 'Оружие',
      'left_hand': 'Левая рука',
      'secondary_weapon': 'Запасное оружие',
      'supplies': 'Расходник',
      'food': 'Еда',
      'potions': 'Зелье',
      'scroll': 'Свиток',
      'reagent': 'Реагент',
      'goods': 'Товары',
    };
    return typeMap[item.type] || item.type || "Разное";
  };

  return (
    <Modal show={show} onHide={onHide} centered className="fantasy-modal" size="lg">
      <Modal.Header closeButton className="fantasy-card-header fantasy-card-header-primary">
        <Modal.Title>📦 Выставить предмет на аукцион</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && (
          <Alert variant="danger" onClose={() => setError("")} dismissible>
            {error}
          </Alert>
        )}

        <Row>
          <Col md={6}>
            <h6 className="fantasy-text-primary mb-3">Выберите предмет:</h6>
            
            {/* Поиск */}
            <Form.Control
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="🔍 Поиск по названию..."
              className="mb-3"
            />

            {filteredItems.length === 0 ? (
              <div className="text-center fantasy-text-muted py-4">
                {(inventoryItems || []).length === 0 
                  ? "В вашем инвентаре нет предметов для выставления"
                  : "Предметы не найдены"
                }
              </div>
            ) : (
              <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                {filteredItems.map(item => (
                  <Card
                    key={item.id}
                    className={`mb-2 fantasy-card ${
                      selectedItem?.id === item.id 
                        ? 'border-primary bg-light' 
                        : ''
                    }`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedItem(item)}
                  >
                    <Card.Body className="p-3">
                      <div className="d-flex justify-content-between align-items-start">
                        <div>
                          {item.name}
                          <small className="fantasy-text-muted">
                            Тип: {getItemType(item)}<br/>
                            Ценность: {item.value || 0} 🌕<br/>
                            Количество: {item.count} шт.
                          </small>
                        </div>
                      </div>
                    </Card.Body>
                  </Card>
                ))}
              </div>
            )}
          </Col>
          
          <Col md={6}>
            <div className="fantasy-card p-3">
              <h6 className="fantasy-text-primary mb-3">Параметры лота:</h6>
              
              {selectedItem && (
                <div className="mb-3 p-2 fantasy-card bg-light">
                  <strong>Выбран:</strong> {selectedItem.name}<br/>
                  <small className="fantasy-text-muted">
                    Автоматически установлены: стартовая цена (50% от ценности) и шаг ставки (10% от ценности)
                  </small>
                </div>
              )}

              <Form>
                <Form.Group className="mb-3">
                  <Form.Label>Стартовая цена (🌕)</Form.Label>
                  <Form.Control
                    type="text"
                    value={formData.start_price}
                    onChange={(e) => handleInputChange('start_price', e.target.value)}
                    placeholder="100"
                  />
                  <Form.Text className="text-muted">
                    Начальная цена лота (авто: 50% от ценности предмета)
                  </Form.Text>
                </Form.Group>

                <Form.Group className="mb-3">
                  <Form.Label>Шаг ставки (🌕)</Form.Label>
                  <Form.Control
                    type="text"
                    value={formData.price_step}
                    onChange={(e) => handleInputChange('price_step', e.target.value)}
                    placeholder="10"
                  />
                  <Form.Text className="text-muted">
                    Минимальное увеличение ставки (авто: 10% от ценности предмета)
                  </Form.Text>
                </Form.Group>

                <Form.Group className="mb-3">
                  <Form.Label>Цена выкупа (🌕)</Form.Label>
                  <Form.Control
                    type="text"
                    value={formData.buyout_price}
                    onChange={(e) => handleInputChange('buyout_price', e.target.value)}
                    placeholder={selectedItem?.value || "0"}
                  />
                  <Form.Text className="text-muted">
                    Цена мгновенного выкупа (авто: полная ценность предмета, 0 - отключить выкуп)
                  </Form.Text>
                </Form.Group>

                <Form.Group className="mb-3" controlId="auction-duration">
                  <Form.Label>Время действия</Form.Label>
                  <Form.Select
                    value={durationHours}
                    disabled={loading}
                    onChange={(e) => {
                      setQuoteNotice('');
                      setFormData(prev => ({ ...prev, duration_hours: Number(e.target.value) }));
                    }}
                  >
                    {DURATIONS.map(({ hours, label }) => (
                      <option key={hours} value={hours}>
                        {label}
                      </option>
                    ))}
                  </Form.Select>
                  {displayedQuote && (
                    <div className="mt-2" aria-live="polite">
                      <p className="mb-1"><strong>{legacyQuote ? 'Ориентировочное завершение' : 'Завершение'}: {formattedEnd}</strong></p>
                      {remaining > 0 ? (shorterLease ? (
                        <Alert variant="warning" className="mt-2 mb-0">
                          <strong>Внимание:</strong> до завершения фактически {formatAuctionRemaining(remaining)}.
                          {' '}Комиссия за выбранные календарные дни составляет {commission} 🌕.
                        </Alert>
                      ) : <p className="mb-0">До завершения {formatAuctionRemaining(remaining)}.</p>) : (
                        <Form.Text role="status">Срок изменился, уточняем новую дату…</Form.Text>
                      )}
                    </div>
                  )}
                  {quoteStatus === 'loading' && <Form.Text role="status">Уточняем срок и комиссию…</Form.Text>}
                  {quoteStatus === 'error' && (
                    <Alert variant="warning" className="mt-2 mb-0">
                      {quoteState.message}{' '}
                      <Button variant="link" className="p-0" disabled={loading}
                        onClick={() => setQuoteRefresh(value => value + 1)}>
                        Повторить запрос
                      </Button>
                    </Alert>
                  )}
                  {legacyQuote && (
                    <Alert variant="warning" className="mt-2 mb-0">
                      Сервер пока не возвращает предварительный расчёт. Показанное время рассчитано по часам устройства.
                      Точную дату сервер сообщит после размещения.
                    </Alert>
                  )}
                  {quoteNotice && <Alert variant="info" className="mt-2 mb-0">{quoteNotice}</Alert>}
                </Form.Group>

                <div className="fantasy-card p-2 bg-light">
                  <small className="fantasy-text-muted">
                    💰 Ваш баланс: <strong>{playerMoney} 🌕</strong><br/>
                    📦 Комиссия: <strong>{commission === null ? 'Уточняется' : `${commission} 🌕`}</strong>
                  </small>
                </div>
              </Form>
            </div>
          </Col>
        </Row>
      </Modal.Body>
      <Modal.Footer>
        <Button 
          className="fantasy-btn fantasy-btn-secondary" 
          onClick={onHide}
          disabled={loading}
        >
          Отмена
        </Button>
        <Button 
          className="fantasy-btn fantasy-btn-gold"
          onClick={handleCreate}
          disabled={!selectedItem || loading || !canPublish || !formData.start_price || !formData.price_step}
        >
          {loading ? 'Создание...' : legacyQuote ? '🏷️ Выставить с ориентировочным сроком' : '🏷️ Выставить на аукцион'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default CreateAuctionModal;
