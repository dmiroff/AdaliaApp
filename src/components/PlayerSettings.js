// src/components/PlayerSettings.js
import React, { useState, useEffect } from 'react';
import { Card, Form, Button, Alert, Spinner, Row, Col, Accordion } from "react-bootstrap";
import { getPlayerSettings, updatePlayerSettings } from "../http/playerSettingsApi";

const PlayerSettings = ({ onSaved }) => {
  const [settings, setSettings] = useState(null);
  const [edits, setEdits] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const response = await getPlayerSettings();
      setSettings(response.data);
    } catch (err) {
      console.error("Ошибка загрузки настроек:", err);
      // Создаем дефолтные настройки для отображения
      setSettings({
        log_type: "compact",
        ability_button_style: "numbers",
        show_dice_images: true,
        show_item_images: true,
        language: "ru",
        theme: "fantasy",
        notifications_enabled: true,
        sound_enabled: true,
        auto_collect_loot: false,
        available_images: [],
        current_image: null
      });
    } finally {
      setLoading(false);
    }
  };

  const supportsExperienceDisplay = settings?.experience_display_mode === "numbers"
    || settings?.experience_display_mode === "percent";
  const savedFields = {
    log_type: settings?.log_type || "compact",
    ability_button_style: settings?.ability_button_style || "numbers",
    experience_display_mode: settings?.experience_display_mode || "numbers",
    show_dice_images: settings?.show_dice_images !== false,
    language: settings?.language || "ru",
    notifications_enabled: settings?.notifications_enabled !== false,
    auto_collect_loot: Boolean(settings?.auto_collect_loot),
  };
  const fields = { ...savedFields, ...edits };

  const handleChange = (event) => {
    const { name, type, value, checked } = event.target;
    setEdits(current => ({ ...current, [name]: type === "checkbox" ? checked : value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError("");
      setSuccess("");
      
      const changed = Object.entries(edits).filter(([name, value]) => value !== savedFields[name]);
      const response = changed.length ? await updatePlayerSettings(Object.fromEntries(changed))
        : await getPlayerSettings();
      const requestedMode = changed.find(([name]) => name === "experience_display_mode")?.[1];
      if (requestedMode && response.data?.experience_display_mode !== requestedMode) {
        throw new Error("Сервер не подтвердил формат опыта.");
      }
      setSettings(response.data);
      onSaved?.(response.data);
      setEdits({});
      setSuccess("Настройки успешно сохранены!");
      
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err.message || "Ошибка при сохранении настроек");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="text-center py-4">
        <Spinner animation="border" variant="info" />
        <p className="mt-2">Загрузка настроек...</p>
      </div>
    );
  }

  return (
    <div className="settings-container">
      {success && <Alert variant="success" className="mb-3">{success}</Alert>}
      {error && <Alert variant="danger" className="mb-3">{error}</Alert>}

      <Form onSubmit={handleSubmit}>
        <Accordion defaultActiveKey="0" className="mb-3">
          {/* Настройки отображения */}
          <Accordion.Item eventKey="0" className="fantasy-card">
            <Accordion.Header className="fantasy-card-header">
              <h5 className="mb-0">📊 Настройки отображения</h5>
            </Accordion.Header>
            <Accordion.Body>
              <Row>
                <Col md={6}>
                  <Form.Group className="mb-3" controlId="player-log-type">
                    <Form.Label>Тип лога:</Form.Label>
                    <Form.Select name="log_type" value={fields.log_type} onChange={handleChange} disabled={saving}>
                      <option value="compact">Компактный (рекомендуется)</option>
                      <option value="detailed">Подробный</option>
                    </Form.Select>
                    <Form.Text className="text-muted">
                      Компактный лог показывает только основные события, подробный — все детали
                    </Form.Text>
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="ability-button-style">
                    <Form.Label>Кнопки боевых умений</Form.Label>
                    <Form.Select
                      name="ability_button_style"
                      value={fields.ability_button_style}
                      onChange={handleChange}
                      disabled={saving}
                      aria-describedby="ability-button-style-help"
                    >
                      <option value="numbers">Номера</option>
                      <option value="names">Названия</option>
                    </Form.Select>
                    <Form.Text id="ability-button-style-help" className="text-muted">
                      Формат меню «Умения» в ВК и игровом чате приложения.
                    </Form.Text>
                  </Form.Group>

                  {supportsExperienceDisplay && (
                    <Form.Group className="mb-3" controlId="experience-display-mode">
                      <Form.Label>Отображение опыта</Form.Label>
                      <Form.Select
                        name="experience_display_mode"
                        value={fields.experience_display_mode}
                        onChange={handleChange}
                        disabled={saving}
                        aria-describedby="experience-display-help"
                      >
                        <option value="numbers">Числа</option>
                        <option value="percent">Проценты уровня</option>
                      </Form.Select>
                      <Form.Text id="experience-display-help" className="text-muted">
                        Прогресс уровня и полученный опыт в профиле и сообщениях игры.
                      </Form.Text>
                    </Form.Group>
                  )}

                  {/*<Form.Group className="mb-3">
                    <Form.Label>Тема оформления:</Form.Label>
                    <Form.Select name="theme" defaultValue={settings.theme || "fantasy"}>
                      <option value="fantasy">Фэнтези (стандартная)</option>
                      <option value="dark">Тёмная</option>
                      <option value="light">Светлая</option>
                      <option value="winter">Зимняя</option>
                    </Form.Select>
                  </Form.Group>*/}
                </Col>

                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Check
                      type="switch"
                      name="show_dice_images"
                      label="Показывать изображения кубиков"
                      checked={fields.show_dice_images}
                      onChange={handleChange}
                      disabled={saving}
                      className="mb-3"
                    />
                    <Form.Text className="text-muted">
                      Отображать графические изображения кубиков при бросках
                    </Form.Text>
                  </Form.Group>
                </Col>
              </Row>
            </Accordion.Body>
          </Accordion.Item>

          {/* Настройки уведомлений */}
          <Accordion.Item eventKey="1" className="fantasy-card mt-3">
            <Accordion.Header className="fantasy-card-header">
              <h5 className="mb-0">🔔 Уведомления и звуки</h5>
            </Accordion.Header>
            <Accordion.Body>
              <Row>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Check
                      type="switch"
                      name="notifications_enabled"
                      label="Включить уведомления"
                      checked={fields.notifications_enabled}
                      onChange={handleChange}
                      disabled={saving}
                      className="mb-3"
                    />
                    <Form.Text className="text-muted">
                      Показывать всплывающие уведомления о событиях в игре
                    </Form.Text>
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>Язык интерфейса:</Form.Label>
                    <Form.Select name="language" value={fields.language} onChange={handleChange} disabled={saving}>
                      <option value="ru">Русский</option>
                    </Form.Select>
                    <Form.Text className="text-muted">
                      Выбор языка для интерфейса и сообщений
                    </Form.Text>
                  </Form.Group>
                </Col>
              </Row>
            </Accordion.Body>
          </Accordion.Item>

          {/* Игровые настройки */}
          <Accordion.Item eventKey="2" className="fantasy-card mt-3">
            <Accordion.Header className="fantasy-card-header">
              <h5 className="mb-0">🎮 Игровые настройки</h5>
            </Accordion.Header>
            <Accordion.Body>
              <Form.Group className="mb-3">
                <Form.Check
                  type="switch"
                  name="auto_collect_loot"
                  label="Автоматически продавать обычное снаряжение"
                  checked={fields.auto_collect_loot}
                  onChange={handleChange}
                  disabled={saving}
                />
                <Form.Text className="text-muted">
                  При включении этой опции обычное снаряжение автоматически будет продаваться (требуется Пожинатель)
                </Form.Text>
              </Form.Group>

              <div className="fantasy-alert fantasy-alert-info mt-3">
                <small>
                  <strong>ℹ️ Важно:</strong> Некоторые настройки требуют перезагрузки страницы для полного применения
                </small>
              </div>
            </Accordion.Body>
          </Accordion.Item>
        </Accordion>

        <div className="text-center mt-4">
          <Button
            type="submit"
            variant="primary"
            disabled={saving}
            className="px-5 fantasy-btn fantasy-btn-primary"
          >
            {saving ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Сохранение...
              </>
            ) : (
              'Сохранить настройки'
            )}
          </Button>
        </div>
      </Form>
    </div>
  );
};

export default PlayerSettings;
