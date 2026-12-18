// src/components/EventShopHistory.js
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Table, Card, Alert, Spinner, Button } from "react-bootstrap";
import { getEventShopHistory } from "../http/eventShopApi";

const translateProductType = (type) => {
  const translations = {
    "consumable": "Расходуемый",
    "cosmetic": "Косметика (случайный)",
    "cosmetic_selectable": "Косметика (заказ)",
    "permanent": "Постоянное улучшение",
    "talent_point": "Очко талантов"
  };
  return translations[type] || type;
};

const EventShopHistory = ({eventType = 'autumn', eventId}) => {
  const [history, setHistory] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(0);

  const loadHistory = useCallback(async () => {
    const revision = ++request.current;
    try {
      setLoading(true);
      setError("");
      const response = await getEventShopHistory({event_type: eventType, ...(eventId != null ? {event_id: eventId} : {})});
      if (revision !== request.current) return;
      if (response.status === 200) {
        setHistory(response.data.purchases || []);
        setStatistics(response.data.statistics);
      } else setError(response.message || "Не удалось загрузить историю покупок");
    } catch (err) {
      if (revision === request.current) setError(err.message);
    } finally {
      if (revision === request.current) setLoading(false);
    }
  }, [eventType, eventId]);

  useEffect(() => {
    setHistory([]);
    setStatistics(null);
    loadHistory();
    return () => {request.current += 1;};
  }, [loadHistory]);

  if (loading) {
    return (
      <div className="text-center">
        <Spinner animation="border" variant="info" />
        <p>Загрузка истории покупок...</p>
      </div>
    );
  }

  return (
    <Card className="fantasy-card">
      <Card.Header className="fantasy-card-header-info">
        <h5 className="fantasy-text-gold">📜 История покупок в событийном магазине</h5>
      </Card.Header>
      <Card.Body>
        {error && <Alert variant="danger">{error}</Alert>}
        
        {statistics && <p>Покупок: {statistics.total_items}</p>}


        <Table striped bordered hover responsive>
          <thead>
            <tr>
              <th>Дата</th>
              <th>Товар</th>
              <th>Тип</th>
              <th>Кол-во</th>
              <th>Цена</th>
              <th>Образ</th>
            </tr>
          </thead>
          <tbody>
            {history.length > 0 ? (
              history.map((purchase) => (
                <tr key={purchase.id}>
                    <td>{purchase.created_at ? new Date(purchase.created_at).toLocaleDateString('ru-RU') : '—'}</td>
                    <td>{purchase.product_name}
                      {purchase.purchase_details?.custom_image_request && <small className="d-block text-break">
                        Без анимации: {purchase.purchase_details.custom_image_request}
                      </small>}
                    </td>
                    <td>{translateProductType(purchase.product_type)}</td>
                    <td>{purchase.quantity}</td>
                    <td>{purchase.price} {purchase.currency_name || "валюты события"}</td>
                    <td>{purchase.selected_image_name || "-"}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6" className="text-center">Пока нет покупок</td>
              </tr>
            )}
          </tbody>
        </Table>

        <Button variant="outline-info" onClick={loadHistory}>
          Обновить историю
        </Button>
      </Card.Body>
    </Card>
  );
};

export default EventShopHistory;
