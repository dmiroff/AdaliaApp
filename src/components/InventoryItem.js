import useItemFavorite from '../hooks/useItemFavorite';
// src/components/InventoryItem.js (ваш оригинальный код с минимальными изменениями)
import { observer } from "mobx-react-lite";
import { useState, useContext, useMemo, useRef } from "react";
import { Row, Col, Image, Offcanvas, Button } from "react-bootstrap";
import exampleImage from "../assets/Images/WIP.webp";
import { useNavigate } from 'react-router-dom';
import { INVENTORY_ROUTE } from "../utils/constants";
import { Context } from "../index";
import { WearDataById, ThrowItemById, SellItemById } from "../http/SupportFunctions";
import ModalAction from "./ModalAction";
import EquipmentComparison from "./EquipmentComparison";
import { MassTransferModal } from "./MassTransferModal";
import GetDataById from "../http/GetData";
import ActionNotice from "./ActionNotice";
import "./InventoryItem.css";

const InventoryItem = ({ 
  devicekey, 
  device, 
  onShowModal,
  onNotify = null,
  isSelected = false, 
  onToggleSelect = null 
}) => {
  const { user } = useContext(Context);
  const imageSrc = device.image
    ? `/assets/Images/${device.image.replace(/^.*?Images\//i, '')}`
    : exampleImage;
  const [showMenu, setShowMenu] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [notice, setNotice] = useState(null);
  const notify = (message, variant = 'success') => {
    (onNotify || setNotice)({message, variant});
  };
  const wearPending = useRef(false);
  const [showModalSell, setShowModalSell] = useState(false);
  const [showModalDrop, setShowModalDrop] = useState(false);
  const [handleRequest, setHandleRequest] = useState(false);
  const navigate = useNavigate();

  // Получаем ID предмета как число
  const itemId = devicekey;
  const { isFavorite, enabled: favoriteEnabled, pending: favoritePending, toggleFavorite } = useItemFavorite(user, itemId, notify);

  const shouldShowLevel = useMemo(() => {
    if (device.level === undefined || device.level === null) return false;
    const levelNum = Number(device.level);
    return !isNaN(levelNum) && levelNum > 0;
  }, [device.level]);

  // Функция для получения цвета редкости
  const getRarityColor = useMemo(() => {
    const name = device.name?.toLowerCase() || '';
    
    if (name.includes('(л)')) {
      return {
        color: '#ff6f00',
        name: 'легендарная',
        badge: 'warning'
      };
    } else if (name.includes('(ор)')) {
      return {
        color: '#8e24aa',
        name: 'очень редкая',
        badge: 'purple'
      };
    } else if (name.includes('(р)')) {
      return {
        color: '#1e88e5',
        name: 'редкая',
        badge: 'primary'
      };
    } else {
      return {
        color: '#757575',
        name: 'обычная',
        badge: 'secondary'
      };
    }
  }, [device.name]);

  // Функция для получения списка ID надетых предметов
  const getEquippedItemIds = useMemo(() => {
    const equippedIds = new Set();
    
    if (user.player_data) {
      const equipmentSlots = [
        'head', 'right_hand', 'left_hand', 'breast_armor', 'cloak',
        'ring_1', 'ring_2', 'ring_3', 'ring_4', 'ring_5',
        'gloves', 'necklace', 'leg_armor', 'boots', 'secondary_weapon',
        'belt', 'arm_armor'
      ];
      
      for (const slot of equipmentSlots) {
        const slotItem = user.player_data[slot];
        
        if (slotItem && slotItem.id !== undefined && slotItem.id !== null) {
          let id;
          if (typeof slotItem.id === 'string') {
            id = slotItem.id;
          } else if (typeof slotItem.id === 'number') {
            id = slotItem.id.toString();
          } else {
            continue;
          }
          
          equippedIds.add(id);
        }
      }
    }

    return equippedIds;
  }, [user.player_data]);

  // Проверяем, надет ли текущий предмет
  const isEquipped = useMemo(() => {
    return getEquippedItemIds.has(String(itemId));
  }, [getEquippedItemIds, itemId]);

  // Проверяем, можно ли продать/выбросить предмет
  const canTransfer = useMemo(() => {
    if (!isEquipped) return true;
    
    const inventoryCount = device.count || 0;
    if (inventoryCount <= 1) {
      return false;
    }
    
    return true;
  }, [isEquipped, device.count]);

  const canTrade = canTransfer && !isFavorite && !favoritePending;

  // Вычисляем максимальное количество для продажи/выбрасывания
  const maxTransferAmount = useMemo(() => {
    if (isEquipped) {
      return Math.max(0, (device.count || 0) - 1);
    }
    return device.count || 0;
  }, [isEquipped, device.count]);

  // Обработчик наведения на текстовую часть
  const handleTextMouseEnter = () => {
    if (window.matchMedia('(hover: hover)').matches) setShowMenu(true);
  };

  const handleTextMouseLeave = () => {
    setShowMenu(false);
  };

  // Обработчик клика на текстовую часть (для мобильных устройств)
  const handleTextClick = (e) => {
    // На мобильных устройствах клик по тексту показывает/скрывает меню
    if (window.innerWidth <= 768) setShowActions(true);
  };

  const handleModalSell = (event) => {
    event.stopPropagation();
    setShowActions(false);
    if (canTrade) {
      setShowModalSell(true);
    }
  };

  const handleModalDrop = (event) => {
    event.stopPropagation();
    setShowActions(false);
    if (canTransfer) {
      setShowModalDrop(true);
    }
  };

  const handleInspect = (event) => {
    event.stopPropagation();
    setShowMenu(false);
    setShowActions(false);
    navigate(INVENTORY_ROUTE + "/" + devicekey);
  };

  const transferItem = async (action, value, close) => {
    if (wearPending.current) return;
    wearPending.current = true;
    setHandleRequest(true);
    try {
      const response = await action(devicekey, value);
      if (!response?.data) throw new Error('Transfer failed');
      user.setPlayerInventory(response.data.inventory_new);
      user.setPlayer(response.data);
      close(false);
      onShowModal(response.message);
    } catch {
      onShowModal('Действие не выполнено. Проверьте связь и попробуйте снова.');
    } finally {
      wearPending.current = false;
      setHandleRequest(false);
    }
  };
  const handleSell = value => transferItem(SellItemById, value, setShowModalSell);
  const handleThrowAway = value => transferItem(ThrowItemById, value, setShowModalDrop);

  const handleWear = async (event) => {
    event.stopPropagation();
    if (wearPending.current) return;
    wearPending.current = true;
    setHandleRequest(true);
    setShowMenu(false);
    try {
      const response = await WearDataById(devicekey);

      if (response.status === 200 && response.data) {
        const playerData = response.data;
        const message = response.message || 'Предмет надет';
        
        if (playerData.inventory_new !== undefined) {
          if (typeof user.setPlayerInventory === 'function') {
            user.setPlayerInventory(playerData.inventory_new);
          }
        }
        
        user.setPlayer(playerData);
        setShowActions(false);
        notify(message);
      } else {
        throw new Error('Invalid response format');
      }
    } catch (error) {
      console.error('Error in handleWear:', error);
      notify('Не удалось надеть предмет. Проверьте связь и попробуйте снова.', 'error');
    } finally {
      wearPending.current = false;
      setHandleRequest(false);
    }
  };

  const handleModalSellClose = () => setShowModalSell(false);
  const handleModalDropClose = () => setShowModalDrop(false);

  const formatItemName = () => {
    if (device.count > 1) {
      return `${device.count} ${device.name}`;
    }
    return device.name;
  };

  return (
    <Row className="mb-3 align-items-center">
      <Col xs={4} md={3} lg={2} className="ps-0 ps-md-2">
        <div 
          className={`inventory-item-image-container ${isSelected ? 'selected' : ''}`}
          onClick={(e) => {
            if (onToggleSelect) {
              e.stopPropagation();
              onToggleSelect(itemId);
            }
          }}
          style={{ 
            position: 'relative',
            backgroundColor: 'rgba(244, 228, 188, 0.8)',
            borderRadius: '10px',
            boxShadow: isSelected ? '0 0 0 3px rgba(40, 167, 69, 0.3)' : '0 2px 5px rgba(0, 0, 0, 0.1)',
            border: `2px solid ${isSelected ? '#28a745' : '#c19a6b'}`,
            cursor: onToggleSelect ? 'pointer' : 'default',
            overflow: 'hidden',
            padding: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            aspectRatio: '1 / 1',
            minHeight: '100px'
          }}
        >
          {/* Чекбокс для выбора предмета */}
          {onToggleSelect && (
            <label
              className="inventory-item-checkbox"
              onClick={event => event.stopPropagation()}
              style={{
                position: 'absolute',
                top: '8px',
                left: '8px',
                zIndex: 100,
                backgroundColor: 'rgba(255, 255, 255, 0.95)',
                borderRadius: '6px',
                padding: '3px',
                border: `2px solid ${isSelected ? '#28a745' : '#8b7355'}`,
                cursor: 'pointer',
                boxShadow: '0 2px 5px rgba(0, 0, 0, 0.2)'
              }}
            >
              <input
                type="checkbox"
                aria-label={`Выбрать: ${device.name}`}
                checked={isSelected}
                onChange={(e) => {
                  e.stopPropagation();
                  onToggleSelect(itemId);
                }}
                onClick={(e) => e.stopPropagation()}
                style={{
                  width: '18px',
                  height: '18px',
                  cursor: 'pointer',
                  margin: 0,
                  accentColor: '#28a745'
                }}
              />
            </label>
          )}
          
          {/* Изображение предмета - ПРОСТОЕ РЕШЕНИЕ */}
          <Image 
            src={imageSrc}
            className="list-images item-image"
            fluid
            loading="lazy"
            onError={(e) => {
              e.target.src = exampleImage;
            }}
            style={{
              width: '100%',
              height: 'auto',
              maxHeight: 'none',
              objectFit: 'contain',
              backgroundColor: 'rgba(255, 255, 255, 0.9)',
              borderRadius: '8px'
            }}
          />
          
          {/* Отображение уровня предмета */}
          {shouldShowLevel && (
            <div 
              className="item-level-badge"
              style={{
                position: 'absolute',
                bottom: '8px',
                right: '8px',
                width: '24px',
                height: '24px',
                backgroundColor: getRarityColor.color,
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'white',
                fontSize: '10px',
                fontWeight: 'bold',
                border: '2px solid white',
                zIndex: 100,
                boxShadow: '0 2px 5px rgba(0, 0, 0, 0.3)'
              }}
              title={`Уровень ${device.level}`}
            >
              {device.level}
            </div>
          )}
          
          {/* Галочка для надетых предметов */}
          {isEquipped && (
            <div 
              className="equipped-badge"
              title="Предмет надет"
              style={{
                position: 'absolute',
                top: '8px',
                right: '8px',
                width: '20px',
                height: '20px',
                backgroundColor: 'rgba(46, 204, 113, 0.95)',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'white',
                fontSize: '12px',
                fontWeight: 'bold',
                zIndex: 100,
                border: '2px solid white',
                boxShadow: '0 2px 5px rgba(0, 0, 0, 0.3)'
              }}
            >
              ✓
            </div>
          )}
        </div>
      </Col>
      
      {/* Колонка с информацией */}
      <Col 
        xs={8} 
        md={9} 
        lg={true} 
        className="pe-0 pe-md-2 text-info-container"
        style={{ 
          fontSize: "0.9rem", 
          cursor: 'pointer',
          position: 'relative',
          paddingTop: '5px',
          paddingBottom: '5px'
        }}
        onMouseEnter={handleTextMouseEnter}
        onMouseLeave={handleTextMouseLeave}
        onClick={handleTextClick}
      >
        <button type="button" className="item-actions-trigger" aria-label={`Действия: ${device.name}`}
          aria-haspopup="dialog" onClick={(event) => { event.stopPropagation(); setShowActions(true); }}>⋯</button>
        {/* Меню появляется в правом верхнем углу текстового блока */}
        {showMenu && (
          <div 
            className="inventory-item-menu-wrapper"
            onMouseEnter={() => setShowMenu(true)}
            onMouseLeave={() => setShowMenu(false)}
          >
            <div style={{ padding: '2px 0' }}>
              <button 
                className="dropdown-item-custom"
                onClick={handleInspect}
              >
                <i className="fas fa-search me-2"></i>
                осмотреть
              </button>
              
              {device.is_equippable && (
                <button 
                  className="dropdown-item-custom"
                  onClick={handleWear}
                disabled={handleRequest}
                >
                  <i className="fas fa-tshirt me-2"></i>
                  надеть
                </button>
              )}
              
              <button 
                className="dropdown-item-custom"
                onClick={handleModalSell}
                disabled={!canTrade}
              >
                <i className="fas fa-coins me-2"></i>
                продать
              </button>
              
              <button 
                className="dropdown-item-custom"
                onClick={handleModalDrop}
                disabled={!canTransfer}
              >
                <i className="fas fa-trash me-2"></i>
                выкинуть
              </button>
            </div>
          </div>
        )}
        
        <div>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', marginBottom: '8px' }}>
            <span style={{ 
              marginRight: '8px', 
              fontWeight: '600',
              color: isSelected ? '#28a745' : '#3e2723',
              fontSize: '1rem',
              lineHeight: '1.2'
            }}>
              <div className="fantasy-text-dark">{formatItemName()}</div>
            </span>
            {favoriteEnabled && <Button size="sm" className="inventory-favorite-toggle ms-1 me-2"
              variant={isFavorite ? 'warning' : 'outline-secondary'}
              aria-label={isFavorite ? `Убрать из избранного: ${device.name}` : `В избранное: ${device.name}`}
              aria-pressed={isFavorite} title="Защита всей стопки от продажи и передачи"
              disabled={favoritePending || handleRequest} onClick={toggleFavorite}>{isFavorite ? '★' : '☆'}</Button>}
            {/* Бейдж редкости */}
            {device.rarity > 1 && (
              <span 
                className="badge"
                style={{ 
                  fontSize: '10px',
                  padding: '3px 8px',
                  marginRight: '4px',
                  backgroundColor: `${getRarityColor.color} !important`,
                  color: device.rarity >= 4 ? '#212529' : 'white',
                  border: `1px solid ${getRarityColor.color}`,
                  borderRadius: '12px'
                }}
                title={getRarityColor.name}
              >
                {getRarityColor.name}
              </span>
            )}
            {isEquipped && (
              <span 
                className="badge bg-success"
                style={{ 
                  fontSize: '10px',
                  padding: '3px 8px',
                  marginRight: '4px',
                  backgroundColor: '#28a745 !important',
                  border: '1px solid #1e7e34',
                  borderRadius: '12px'
                }}
                title="Предмет надет"
              >
                <i className="fas fa-check-circle me-1"></i>
                надет
              </span>
            )}
            {!canTransfer && isEquipped && (
              <span 
                className="badge bg-warning"
                style={{ 
                  fontSize: '10px',
                  padding: '3px 8px',
                  backgroundColor: '#ffc107 !important',
                  color: '#212529 !important',
                  border: '1px solid #e0a800',
                  borderRadius: '12px'
                }}
                title="Нельзя продать/выбросить единственный надетый экземпляр"
              >
                <i className="fas fa-lock me-1"></i>
                заблокирован
              </span>
            )}
            {isSelected && (
              <span 
                className="badge bg-info"
                style={{ 
                  fontSize: '10px',
                  padding: '3px 8px',
                  backgroundColor: '#17a2b8 !important',
                  border: '1px solid #138496',
                  borderRadius: '12px'
                }}
                title="Предмет выбран"
              >
                <i className="fas fa-check me-1"></i>
                выбран
              </span>
            )}
          </div>
          
          <div style={{ marginBottom: "8px" }}>
            <span style={{ color: '#ffd700', fontWeight: '700', fontSize: '1.1rem' }}>
              <i className="fas fa-coins me-1"></i>
              <div className="fantasy-text-dark">{device.value} 🌕</div>
            </span>
          </div>
          
          {device.description && (
            <div style={{ 
              marginTop: "4px", 
              fontSize: "0.85rem", 
              color: '#666',
              lineHeight: '1.3',
              display: '-webkit-box',
              WebkitLineClamp: '2',
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}>
              {device.description}
            </div>
          )}
        </div>
      </Col>
      
      {/* Модальные окна */}
      <ActionNotice notice={notice} onDismiss={() => setNotice(null)} />
      <Offcanvas show={showActions} onHide={() => setShowActions(false)} placement="bottom"
        className="item-actions-sheet" aria-labelledby={`item-actions-${itemId}`}>
        <Offcanvas.Header closeButton>
          <Offcanvas.Title id={`item-actions-${itemId}`}>{device.name}</Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body>
          <div className="item-sheet-summary">
            <span>{device.count || 1} шт. · {device.weight ?? '—'} кг · {device.value ?? 0} монет</span>
            {device.description && <p>{device.description}</p>}
            {isEquipped && <p>Предмет надет. Единственный надетый экземпляр остаётся у вас.</p>}
          </div>
          {isFavorite && <p>⭐ Избранное: продажа и передача защищены для всей стопки.</p>}
          <EquipmentComparison item={device} player={user.player_data} />
          <div className="d-grid gap-2 item-sheet-actions">
            <Button className="fantasy-btn" onClick={handleInspect}>Осмотреть</Button>
            {favoriteEnabled && <Button className="fantasy-btn" disabled={favoritePending || handleRequest}
              aria-pressed={isFavorite} onClick={toggleFavorite}>{favoritePending ? 'Сохраняем…' : isFavorite ? '★ Убрать из избранного' : '☆ В избранное'}</Button>}
            {device.is_equippable && <Button className="fantasy-btn" disabled={handleRequest}
              onClick={handleWear}>{handleRequest ? 'Надеваем…' : 'Надеть'}</Button>}
            <Button className="fantasy-btn" disabled={!canTrade || handleRequest} onClick={() => {setShowActions(false); setShowTransfer(true);}}>Передать</Button>
            <details className="item-destructive-actions"><summary>Продать или выбросить</summary>
              <Button className="fantasy-btn" disabled={!canTrade || handleRequest} onClick={handleModalSell}>Продать</Button>
              <Button variant="outline-danger" disabled={!canTransfer || handleRequest} onClick={handleModalDrop}>Выбросить</Button>
            </details>
          </div>
        </Offcanvas.Body>
      </Offcanvas>

      {showTransfer && <MassTransferModal show onClose={() => setShowTransfer(false)}
        selectedItems={new Set([String(itemId)])}
        inventory={{[itemId]: {...device, count: maxTransferAmount}}}
        onSuccess={async (message) => { notify(message || 'Предмет передан'); try {const response = await GetDataById(); if (response?.data) {
          user.setPlayer(response.data); user.setPlayerInventory(response.data.inventory_new || {});
        }} catch {notify('Передача выполнена. Обновите рюкзак, чтобы увидеть остаток.');}}} />}
      <ModalAction
        show={showModalSell} 
        onClose={handleModalSellClose} 
        device={device}
        devicekey={devicekey}
        action={handleSell}
        handleRequest={handleRequest}
        title="Продать предмет"
        actionButtonText="Продать"
        maxAmount={maxTransferAmount}
        backdrop="static" 
        keyboard={false} 
        centered
      />

      <ModalAction
        show={showModalDrop} 
        onClose={handleModalDropClose} 
        device={device}
        devicekey={devicekey}
        action={handleThrowAway}
        handleRequest={handleRequest}
        title="Выбросить предмет"
        actionButtonText="Выбросить"
        maxAmount={maxTransferAmount}
        backdrop="static" 
        keyboard={false} 
        centered
      />
    </Row>
  );
};

export default observer(InventoryItem);
