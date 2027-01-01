import React, { useState, useContext, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  Card, 
  Table, 
  ProgressBar, 
  Badge, 
  Button, 
  Modal, 
  Form, 
  Alert, 
  Spinner, 
  Row, 
  Col,
  InputGroup,
  Container
} from 'react-bootstrap';
import { observer } from "mobx-react-lite";
import { Context } from "../../index";
import { toJS } from 'mobx';
import { settlementService } from '../../services/SettlementService';
import { readSession, isSessionCurrent } from '../../http/session';
import SettlementDepositModal, { depositLimit, validDepositQuantity } from './SettlementDepositModal';

// Полный список реагентов (без изменений)
const RESOURCES_DATA = {
  48: "Коготь страшной крысы",
  66: "Крысиный хвост",
  67: "Крысиная шкура",
  68: "Кровь крысы",
  69: "Длинный крысиный хвост",
  70: "Огромная крысиная кожа",
  74: "Кровь страшной крысы",
  75: "Резцы крысы",
  76: "Алмаз",
  77: "Рубин",
  78: "Изумруд",
  79: "Сапфир",
  80: "Янтарь",
  81: "Аметист",
  82: "Нитка",
  83: "Ржавый гвоздь",
  102: "Мешок зерна",
  103: "Зерно",
  104: "Голова короля крыс",
  105: "Пружина",
  107: "Заячья шкурка",
  108: "Заячья лапка",
  124: "Камень забвения",
  262: "Снежок",
  400: "Клык змеи",
  401: "Простой яд",
  402: "Кожа змеи",
  403: "Кожа громовой лягушки",
  404: "Железы громовой лягушки",
  406: "Лягушачьи лапки",
  407: "Шкура волка",
  408: "Эктоплазма муравья",
  409: "Кристалловидные антенны",
  410: "Муравьиный феромон",
  411: "Кремниевая пыль",
  412: "Воплощение камня",
  415: "Голова медузы-горгоны",
  416: "Эссенция призрака",
  417: "Шкура тролля",
  418: "Жвалы Червя",
  419: "Шкура пантеры",
  420: "Яд лесного паука",
  421: "Шкура виверны",
  422: "Перья гарпии",
  423: "Электрические железы",
  426: "Эктоплазма",
  428: "Пыльца феи",
  429: "Шкура барса",
  433: "Голова сирены",
  442: "Шкура оленя",
  443: "Рога оленя",
  469: "Перо ветра",
  470: "Рога короля чащи",
  471: "Семя отравы",
  472: "Сердце льда",
  87: "Ракушка",
  88: "Жемчужина",
  89: "Чёрная жемчужина",
  1100: "Пещерный папоротник",
  1101: "Трубочный гриб",
  1102: "Хвощ",
  1103: "Бледнолистая лилия",
  1104: "Шипокуст",
  1105: "Паутинка",
  1106: "Канализационный огурец",
  1107: "Сталеплодник",
  1108: "Трещиноцвет",
  1109: "Светогриб",
  1110: "Слизневик",
  1111: "Крапива обыкновенная",
  1112: "Зверобой",
  1113: "Горец птичий",
  1114: "Полынь горькая",
  1115: "Пастушья сумка",
  1116: "Шалфей",
  1117: "Трава-мурава",
  1118: "Подорожник",
  1119: "Клевер луговой",
  1120: "Конский щавель",
  1121: "Лох узколистный",
  1122: "Дикий мак",
  1123: "Лопух",
  1124: "Хмель обыкновенный",
  1125: "Щавель дикий",
  1126: "Одуванчик",
  1127: "Пырей",
  1128: "Цикорий",
  1129: "Чистотел",
  1130: "Тысячелистник",
  1131: "Орочник колючий",
  1132: "Душица",
  1133: "Ромашка",
  1134: "Пижма обыкновенная",
  1135: "Тимьян ползучий",
  1136: "Пион уклоняющегося",
  1137: "Комдальский чай",
  1138: "Золотая розга",
  1139: "Бадан толстолистный",
  1140: "Шлемник обыкновенный",
  1141: "Лишайник бородатый",
  1142: "Солодка голая",
  1143: "Камнеломка",
  1144: "Горечавка",
  1145: "Эльфский эдельвейс",
  1146: "Родиола Розовая",
  1147: "Кровохлёбка лекарственная",
  1148: "Пустырник",
  1149: "Валериана горная",
  1150: "Рогоз узколистный",
  1151: "Морской лотос",
  1152: "Стрелолист",
  1153: "Морские водоросли",
  1154: "Копеечник забытый",
  1155: "Мох прибрежный",
  1156: "Мята перечная",
  1157: "Боярышник",
  1158: "Девясил высокий",
  1159: "Калина красная",
  1160: "Белена чёрная",
  1161: "Дурман синий",
  1162: "Зайцегуб опьяняющий",
  1163: "Вяз",
  1164: "Ольха",
  1165: "Липа",
  1166: "Череда",
  1167: "Акация",
  1168: "Горная гвоздика",
  1169: "Лечебная хоста",
  1170: "Соболятник",
  1171: "Пион древовидный",
  1172: "Самшит колхидский",
  1173: "Тис ягодный",
  1174: "Магнолия",
  1175: "Горная герань",
  1176: "Морская звезда",
  1177: "Чёрный осьминог",
  1178: "Рыба-игла",
  1179: "Ледяная треска",
  1180: "Огненный окунь",
  1181: "Воздушный скат",
  1182: "Электрический угорь",
  1183: "Скалистый треск",
  1184: "Императорская гарнира",
  1185: "Призрачный угорь",
  1186: "Искрящийся гуппи",
  1187: "Золотая рыбка",
  1188: "Панцирь краба",
  1189: "Воплощение огня",
  1190: "Жало скорпиона",
  1191: "Хитин скорпиона",
  1192: "Воплощение жизни",
  1193: "Воплощение ветра",
  1194: "Воплощение молнии",
  1195: "Воплощение льда",
  1196: "Воплощение света",
  1197: "Воплощение звука",
  1198: "Воплощение власти",
  1199: "Воплощение тьмы",
  1200: "Воплощение смерти",
};

const CONSTRUCTION_RESOURCES = {
  112: "Железная руда",
  114: "Бревно",
  115: "Мешок угля",
  116: "Песчаник",
  117: "Мешок песка",
  118: "Стекло",
  119: "Доска", 
  120: "Сталь",
  121: "Каменный блок",
  413: "Глиняная пластина",
  414: "Каменная пластина"
};

const LEATHER_TIER_RESOURCES = {
  'leather_t1': "Кожа T1",
  'leather_t2': "Кожа T2", 
  'leather_t3': "Кожа T3"
};

// Добавляем числовые ID для кожи T1-T3 для обратной совместимости
const LEATHER_NUMERIC_IDS = {
  10001: "Кожа T1",
  10002: "Кожа T2",
  10003: "Кожа T3"
};

// Маппинг строковых ID кожи в числовые для API
const LEATHER_ID_MAPPING = {
  'leather_t1': 10001,
  'leather_t2': 10002,
  'leather_t3': 10003
};

const ALL_RESOURCES = { ...RESOURCES_DATA, ...CONSTRUCTION_RESOURCES, ...LEATHER_TIER_RESOURCES, ...LEATHER_NUMERIC_IDS };

// Коды строительных материалов для расчета использования склада
const CONSTRUCTION_CODES = ["112", "114", "115", "116", "117", "118", "119", "120", "121", "413", "414"];

// Функция для проверки, является ли ресурс кожей
const isLeatherResource = (resourceId) => {
  const idStr = String(resourceId);
  return ['leather_t1', 'leather_t2', 'leather_t3', '10001', '10002', '10003'].includes(idStr);
};

// Функция для проверки, является ли ресурс строительным материалом
const isConstructionResource = (resourceId) => {
  const idStr = String(resourceId);
  return CONSTRUCTION_CODES.includes(idStr);
};

const getResourceName = (key) => {
  const idStr = String(key);
  
  if (ALL_RESOURCES[idStr] !== undefined) {
    return ALL_RESOURCES[idStr];
  }
  
  const id = parseInt(key);
  if (!isNaN(id) && ALL_RESOURCES[id] !== undefined) {
    return ALL_RESOURCES[id];
  }
  
  return `Ресурс ${key}`;
};

const getResourceTypeDisplay = (resourceId) => {
  const strId = String(resourceId);
  
  if (CONSTRUCTION_RESOURCES[strId] !== undefined) {
    return 'Стройматериал';
  }
  
  const id = parseInt(resourceId);
  if (!isNaN(id) && CONSTRUCTION_RESOURCES[id] !== undefined) {
    return 'Стройматериал';
  }
  
  if (isLeatherResource(resourceId)) {
    return 'Кожа';
  }
  
  const hideIds = [67, 70, 402, 403, 407, 417, 419, 421, 429, 442, 1197];
  if (hideIds.includes(id)) {
    return 'Шкура';
  }
  
  return 'Реагент';
};

const getResourceBadgeColor = (resourceId) => {
  const strId = String(resourceId);
  
  if (CONSTRUCTION_RESOURCES[strId] !== undefined) {
    return 'info';
  }
  
  const id = parseInt(resourceId);
  if (!isNaN(id) && CONSTRUCTION_RESOURCES[id] !== undefined) {
    return 'info';
  }
  
  if (isLeatherResource(resourceId)) {
    if (resourceId === 'leather_t1' || resourceId === 10001) return 'warning';
    if (resourceId === 'leather_t2' || resourceId === 10002) return 'primary';
    if (resourceId === 'leather_t3' || resourceId === 10003) return 'danger';
  }
  
  const hideIds = [67, 70, 402, 403, 407, 417, 419, 421, 429, 442, 1197];
  if (hideIds.includes(id)) {
    if ([403, 1197, 417, 421].includes(id)) return 'danger';
    if ([70, 407, 419, 429, 442].includes(id)) return 'primary';
    return 'warning';
  }
  
  return 'secondary';
};

// Функция для преобразования ID ресурса для API
const getResourceIdForApi = (resourceId) => {
  if (LEATHER_ID_MAPPING[resourceId]) {
    return LEATHER_ID_MAPPING[resourceId];
  }
  if (isLeatherResource(resourceId)) {
    return parseInt(resourceId) || resourceId;
  }
  const numId = parseInt(resourceId);
  return isNaN(numId) ? resourceId : numId;
};

// Функция для безопасного преобразования данных в строку
const safeToString = (value) => {
  if (value == null) return '';
  
  if (typeof value === 'object') {
    if (value.msg) {
      return value.msg;
    }
    else if (value.message) {
      return value.message;
    }
    else if (Array.isArray(value)) {
      return value.map(item => safeToString(item)).join(', ');
    }
    else {
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    }
  }
  
  return String(value);
};

// ========== FIXED: 2 formats support ==========
// Функция для безопасного получения количества ресурса из форматов:
// 1) число: 12
// 2) объект: { count: 12 }
const getResourceCount = (value) => {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const num = Number(value);
    return isNaN(num) ? 0 : num;
  }
  if (typeof value === 'object') {
    // Прямое поле count
    if ('count' in value) {
      const count = Number(value.count);
      return isNaN(count) ? 0 : count;
    }
    // Если объект, но count нет, пробуем привести к числу (маловероятно)
    const num = Number(value);
    if (!isNaN(num)) return num;
  }
  return 0;
};
// ===============================================

const TakeResourceModal = ({ 
  show, 
  onClose, 
  resource, 
  onTake,
  limit,
  loading = false,
  canTake = true
}) => {
  const [quantity, setQuantity] = useState(1);
  const [alert, setAlert] = useState(null);

  const maximum = Math.min(resource?.amount ?? 0, limit?.max_quantity ?? Infinity);
  const canTakeSelectedAmount = quantity > 0 && quantity <= maximum;

  useEffect(() => {
    setQuantity(1);
    setAlert(null);
  }, [resource?.id]);

  useEffect(() => {
    setQuantity(value => Math.min(Math.max(1, value), maximum));
  }, [maximum]);

  const handleQuantityChange = (value) => {
    const newValue = parseInt(value) || 1;
    setAlert(null);
    setQuantity(Math.min(Math.max(1, newValue), maximum));
  };

  const handleInputChange = (value) => {
    const numValue = parseInt(value);
    if (isNaN(numValue) || numValue < 1) {
      return;
    }
    handleQuantityChange(numValue);
  };

  const handleSubmit = async () => {
    if (!resource || !canTake || !canTakeSelectedAmount || loading) return;
    
    if (isLeatherResource(resource.id)) {
      setAlert({
        type: 'danger',
        message: 'Ресурсы кожи не могут быть забраны со склада'
      });
      return;
    }
    
    try {
      const resourceIdForApi = getResourceIdForApi(resource.id);
      setAlert(null);
      const error = await onTake(resourceIdForApi, quantity);
      if (error) setAlert({type: 'danger', message: error});
    } catch (error) {
      setAlert({
        type: 'danger',
        message: safeToString(error.message || error || 'Ошибка при заборе ресурса')
      });
    }
  };

  if (!resource) return null;

  const isLeather = isLeatherResource(resource.id);

  return (
    <Modal 
      show={show} 
      onHide={onClose}
      backdrop="static"
      centered
      className="fantasy-modal"
    >
      <Modal.Header closeButton className="fantasy-card-header fantasy-card-header-primary">
        <Modal.Title className="fantasy-text-gold">
          <i className="fas fa-download me-2"></i>
          Забрать ресурс со склада
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="fantasy-card">
        {alert && (
          <Alert variant={alert.type} className="mb-3">
            <i className={`fas fa-${alert.type === 'success' ? 'check-circle' : 'exclamation-circle'} me-2`}></i>
            {safeToString(alert.message)}
          </Alert>
        )}

        <div className="mb-4">
          <h6 className="fantasy-text-gold">
            <i className="fas fa-cube me-2"></i>
            {safeToString(resource.name)}
            {isLeather && (
              <Badge bg="danger" className="ms-2">
                <i className="fas fa-exclamation-triangle me-1"></i>
                Недоступно для забора
              </Badge>
            )}
          </h6>
          <div className="alert alert-info fantasy-alert">
            <i className="fas fa-info-circle me-2"></i>
            Ресурс будет перемещен в ваш инвентарь.
            <br />
            <small>
              ID ресурса: <Badge bg="info">{safeToString(resource.id)}</Badge>
              <br />
              Тип: <Badge bg={getResourceBadgeColor(resource.id)}>
                {safeToString(getResourceTypeDisplay(resource.id))}
              </Badge>
              {isLeather && (
                <>
                  <br />
                  <small className="text-danger">
                    <i className="fas fa-ban me-1"></i>
                    Этот тип ресурса не может быть забран со склада
                  </small>
                </>
              )}
            </small>
          </div>
        </div>

        <div className="mb-4">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="fantasy-text-dark">Количество для забора</span>
            <span className="fantasy-text-muted">
              На складе: {safeToString(resource.amount)} шт
            </span>
          </div>

          {limit && maximum > 0 && (
            <p className="fantasy-text-dark">Можно забрать до {maximum} шт.</p>
          )}
          <div className="d-flex flex-column gap-3">
            <div className="d-flex align-items-center gap-3">
              <span className="fantasy-text-dark">Прямой ввод:</span>
              <div className="d-flex align-items-center gap-2">
                <Button
                  variant="outline-secondary"
                  size="sm"
                  onClick={() => handleQuantityChange(1)}
                  disabled={quantity <= 1 || loading || !canTake || isLeather || !maximum}
                  className="fantasy-btn"
                  title="Установить минимум"
                >
                  Мин
                </Button>

                <InputGroup size="sm" style={{ width: '120px' }}>
                  <Button
                    variant="outline-secondary"
                    onClick={() => handleQuantityChange(quantity - 1)}
                    disabled={quantity <= 1 || loading || !canTake || isLeather || !maximum}
                    className="fantasy-btn"
                  >
                    -
                  </Button>
                  <Form.Control
                    type="number"
                    min="1"
                    max={Math.max(1, maximum)}
                    value={quantity}
                    onChange={(e) => handleInputChange(e.target.value)}
                    className="text-center fantasy-input"
                    disabled={loading || !canTake || isLeather || !maximum}
                  />
                  <Button
                    variant="outline-secondary"
                    onClick={() => handleQuantityChange(quantity + 1)}
                    disabled={quantity >= maximum || loading || !canTake || isLeather || !maximum}
                    className="fantasy-btn"
                  >
                    +
                  </Button>
                </InputGroup>

                <Button
                  variant="outline-secondary"
                  size="sm"
                  onClick={() => handleQuantityChange(maximum)}
                  disabled={quantity >= maximum || loading || !canTake || isLeather || !maximum}
                  className="fantasy-btn"
                  title="Установить максимум"
                >
                  Макс
                </Button>
              </div>
            </div>

            <div className="d-flex align-items-center gap-3">
              <span className="fantasy-text-dark">Ползунок:</span>
              <Form.Range
                min="1"
                max={Math.max(1, maximum)}
                value={quantity}
                onChange={(e) => handleQuantityChange(parseInt(e.target.value))}
                className="flex-grow-1"
                disabled={loading || !canTake || isLeather || !maximum}
              />
            </div>

            <div className="d-flex align-items-center gap-3">
              <span className="fantasy-text-dark">Быстрый выбор:</span>
              <div className="d-flex gap-1">
                {[1, 5, 10, 25, 50, 100].map(num => (
                  <Button
                    key={num}
                    variant="outline-primary"
                    size="sm"
                    onClick={() => handleQuantityChange(num)}
                    disabled={loading || !canTake || isLeather || num > maximum}
                    className="fantasy-btn"
                    active={quantity === num}
                  >
                    {num}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3">
            <div className="d-flex justify-content-between small fantasy-text-muted">
              <span>0</span>
              <span>Забирается: {quantity} из {safeToString(resource.amount)}</span>
              <span>{safeToString(resource.amount)}</span>
            </div>
            <div className="progress" style={{ height: '6px' }}>
              <div 
                className="progress-bar bg-primary" 
                role="progressbar" 
                style={{ width: `${resource.amount ? (quantity / resource.amount) * 100 : 0}%` }}
                aria-valuenow={quantity}
                aria-valuemin="0"
                aria-valuemax={resource.amount}
              />
            </div>
          </div>
        </div>

        <div className="fantasy-card mb-3">
          <div className="row text-center">
            {limit?.weight != null && (
              <div className="col-6">
                <div className="fantasy-text-muted">Вес выбранных ресурсов</div>
                <div className="fantasy-text-dark fs-5">{Number((quantity * limit.weight).toFixed(6))}</div>
              </div>
            )}
            <div className={limit?.weight != null ? 'col-6' : 'col-12'}>
              <div className="mb-2">
                <div className="fantasy-text-muted">Будет забрано:</div>
                <div className="fantasy-text-dark fs-5">
                  {quantity} шт
                </div>
              </div>
            </div>
          </div>
        </div>

        {!canTake && (
          <Alert variant="warning" className="fantasy-alert mt-3">
            <i className="fas fa-exclamation-triangle me-2"></i>
            Только офицеры и лидер гильдии могут забирать ресурсы со склада
          </Alert>
        )}

        {isLeather && (
          <Alert variant="danger" className="fantasy-alert mt-3">
            <i className="fas fa-ban me-2"></i>
            Ресурсы кожи (T1-T3) не могут быть забраны со склада
          </Alert>
        )}

        {!alert && !canTakeSelectedAmount && canTake && !isLeather && (
          <Alert variant="danger" className="fantasy-alert mt-3">
            <i className="fas fa-exclamation-triangle me-2"></i>
            {limit?.reason || 'Невозможно забрать указанное количество.'}
          </Alert>
        )}
      </Modal.Body>
      <Modal.Footer className="d-flex justify-content-between border-top border-secondary">
        <Button 
          variant="secondary" 
          onClick={onClose}
          disabled={loading}
          className="fantasy-btn"
        >
          <i className="fas fa-times me-2"></i>
          Отмена
        </Button>
        <Button 
          variant="primary"
          onClick={handleSubmit}
          disabled={loading || !canTake || !canTakeSelectedAmount || isLeather}
          className="fantasy-btn fantasy-btn-primary"
        >
          {loading ? (
            <>
              <Spinner animation="border" size="sm" className="me-2" />
              Забор...
            </>
          ) : (
            <>
              <i className="fas fa-download me-2"></i>
              Забрать {quantity} ресурс(ов)
            </>
          )}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

const SettlementStorage = observer(() => {
  const { settlement, user, guild } = useContext(Context);
  
  const [refreshing, setRefreshing] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  
  const [selectedResource, setSelectedResource] = useState(null);
  const [showTakeModal, setShowTakeModal] = useState(false);
  const [takeLoading, setTakeLoading] = useState(false);
  
  const [storeAllLoading, setStoreAllLoading] = useState(false);
  const [storeHidesLoading, setStoreHidesLoading] = useState(false);
  const [depositCategory, setDepositCategory] = useState(null);
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState(null);
  const [storageView, setStorageView] = useState(null);
  const [storageLoading, setStorageLoading] = useState(true);
  const [storageError, setStorageError] = useState(null);
  const pendingOperation = useRef(false);
  const latestStorageRequest = useRef(0);
  const notificationTimer = useRef(null);
  
  const [notification, setNotification] = useState({ show: false, type: '', message: '' });
  
  const [inventoryView, setInventoryView] = useState(null);
  const [hasMessenger, setHasMessenger] = useState(false);
  const [inventoryError, setInventoryError] = useState(null);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  
  const showNotification = (type, message) => {
    clearTimeout(notificationTimer.current);
    setNotification({ show: true, type, message: safeToString(message) });
    notificationTimer.current = setTimeout(() => setNotification({ show: false, type: '', message: '' }), 5000);
  };
  useEffect(() => () => clearTimeout(notificationTimer.current), []);

  const playerId = user.user?.id;
  const guildId = guild.guildData?.id;
  const scope = `${playerId}/${guildId}`;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const playerInventory = inventoryView?.scope === scope ? inventoryView.resources : null;
  const snapshot = storageView?.scope === scope ? storageView.data : null;
  const hasDepositContract = Array.isArray(snapshot?.deposit_items) && typeof snapshot.can_deposit === 'boolean';
  const canDeposit = hasDepositContract && snapshot.can_deposit;
  const blockedReason = hasDepositContract && !canDeposit ? (snapshot.deposit_block_reason || 'Сейчас складывать ресурсы недоступно.') : null;
  const constructionDepositItems = hasDepositContract ? snapshot.deposit_items.filter(item => item.resource_type === 'construction') : [];
  const hidesDepositItems = hasDepositContract ? snapshot.deposit_items.filter(item => item.resource_type === 'hides') : [];
  const mutationBusy = storeAllLoading || storeHidesLoading || takeLoading || depositLoading;

  const fetchInventoryData = useCallback(async () => {
    if (!playerId) return false;
    const session = readSession();
    const current = () => scopeRef.current === scope && isSessionCurrent(session);
    setInventoryLoading(true);
    setInventoryError(null);
    try {
      const response = await settlementService.getPlayerResources(playerId, 'settlement');
      if (!current()) return false;
      if (response.status !== 200 || !response.data?.resources) {
        throw new Error('Не удалось загрузить ресурсы. Нажмите «Обновить», чтобы повторить.');
      }
      setInventoryView({ scope, resources: response.data.resources });
      setHasMessenger(Boolean(response.data.has_messenger));
      return true;
    } catch (error) {
      if (current()) setInventoryError(error.message);
      return false;
    } finally {
      if (current()) setInventoryLoading(false);
    }
  }, [playerId, scope]);

  const publishStorageView = useCallback((data, syncSettlement = false) => {
    if (!data?.resources || typeof data.resources !== 'object' || Array.isArray(data.resources)) return false;
    setStorageView({ scope, data });
    if (syncSettlement && settlement.setSettlementData && settlement.settlementData) {
      const current = toJS(settlement.settlementData);
      settlement.setSettlementData({ ...current, storage: data.resources,
        ...(current.resources ? { resources: data.resources } : {}) });
    }
    return true;
  }, [scope, settlement]);

  const fetchStorageData = useCallback(async (syncSettlement = false) => {
    if (guildId == null || !playerId) return false;
    const session = readSession();
    const request = ++latestStorageRequest.current;
    const current = () => request === latestStorageRequest.current && scopeRef.current === scope && isSessionCurrent(session);
    setStorageLoading(true);
    setStorageError(null);
    try {
      const result = await settlementService.getStorageData(guildId);
      if (!current()) return false;
      if (result.status !== 200 || !publishStorageView(result.data, syncSettlement)) {
        throw new Error(result.message || 'Не удалось загрузить склад поселения.');
      }
      return true;
    } catch (error) {
      if (current()) {
        setStorageError(error.message || 'Не удалось загрузить склад поселения.');
        setStorageView(null);
      }
      return false;
    } finally {
      if (current()) setStorageLoading(false);
    }
  }, [guildId, playerId, scope, publishStorageView]);

  const storageData = useMemo(() => {
    if (snapshot) return snapshot.resources;
    const data = settlement.settlementData;
    return data?.resources || data?.storage || {};
  }, [snapshot, settlement.settlementData]);

  const playerRole = useMemo(() => {
    if (guild.guildData && guild.guildData.player_role) {
      return guild.guildData.player_role;
    }
    return 'member';
  }, [guild.guildData]);

  const canTakeResources = useMemo(() => {
    return playerRole === 'leader' || playerRole === 'officer';
  }, [playerRole]);
  
  const isLeader = useMemo(() => {
    return playerRole === 'leader';
  }, [playerRole]);
  
  const isOfficerOrLeader = useMemo(() => {
    return playerRole === 'officer' || playerRole === 'leader';
  }, [playerRole]);
  
  const refreshAllData = async (notify = true) => {
    const session = readSession();
    const current = () => scopeRef.current === scope && isSessionCurrent(session);
    setRefreshing(true);
    try {
      if (settlement.fetchSettlementData && hasGuildData && guildId != null) {
        await settlement.fetchSettlementData(guildId);
      }
      if (!current()) return false;
      const [inventoryOk, storageOk] = await Promise.all([fetchInventoryData(), fetchStorageData()]);
      if (current() && notify !== false && inventoryOk && storageOk) showNotification('success', 'Данные обновлены');
      return storageOk;
    } catch (error) {
      if (current()) showNotification('error', 'Ошибка при обновлении данных');
      return false;
    } finally {
      if (current()) setRefreshing(false);
    }
  };

  useEffect(() => {
    setDepositCategory(null);
    setDepositError(null);
    setShowTakeModal(false);
    setSelectedResource(null);
    setRefreshing(false);
    setStorageView(null);
    setStorageError(null);
    setInventoryView(null);
    setInventoryError(null);
    setHasMessenger(false);
  }, [scope]);

  useEffect(() => {
    if (!settlement.activeTab || settlement.activeTab === 'storage') {
      fetchInventoryData();
      fetchStorageData();
    }
    return () => { latestStorageRequest.current += 1; };
  }, [fetchInventoryData, fetchStorageData, settlement.activeTab]);

  const getPlayerResourcesByType = useMemo(() => {
    if (!playerInventory || typeof playerInventory !== 'object' || Object.keys(playerInventory).length === 0) {
      return { construction: [], hides: [], leatherTier: [], other: [], all: [] };
    }
    
    const resources = [];
    
    Object.entries(playerInventory).forEach(([key, value]) => {
      try {
        if (!value) return;
        
        let resourceId, amount;
        
        if (typeof value === 'object' && value !== null) {
          if ('count' in value) {
            amount = value.count;
            resourceId = key;
          } else if ('amount' in value) {
            amount = value.amount;
            resourceId = key;
          } else if ('quantity' in value) {
            amount = value.quantity;
            resourceId = key;
          } else {
            return;
          }
        }
        else if (typeof value === 'number') {
          resourceId = key;
          amount = value;
        }
        else if (typeof value === 'string') {
          resourceId = key;
          amount = parseInt(value);
          if (isNaN(amount)) return;
        }
        else {
          return;
        }
        
        const numAmount = Number(amount);
        if (!isNaN(numAmount) && numAmount > 0) {
          const id = String(resourceId);
          
          resources.push({
            id: id,
            name: getResourceName(id),
            amount: numAmount,
            type: getResourceTypeDisplay(id),
            inventoryId: key,
            rawData: value
          });
        }
      } catch (error) {
        console.error('Ошибка обработки ресурса:', key, value, error);
      }
    });
    
    const construction = resources.filter(r => r.type === 'Стройматериал');
    const hides = resources.filter(r => r.type === 'Шкура');
    const leatherTier = resources.filter(r => r.type === 'Кожа');
    const other = resources.filter(r => !['Стройматериал', 'Шкура', 'Кожа'].includes(r.type));
    
    return { construction, hides, leatherTier, other, all: resources };
  }, [playerInventory]);
  
  // FIXED: 2 formats support for storage data
  const getStorageResourcesByType = useMemo(() => {
    if (!storageData || typeof storageData !== 'object') {
      return { construction: [], hides: [], leatherTier: [], other: [], all: [] };
    }
    
    const resources = Object.entries(storageData)
      .filter(([key, value]) => {
        const amount = getResourceCount(value);
        return amount > 0;
      })
      .map(([key, value]) => {
        const amount = getResourceCount(value);
        return {
          id: key,
          name: getResourceName(key),
          amount: amount,
          type: getResourceTypeDisplay(key)
        };
      });
    
    const construction = resources.filter(r => r.type === 'Стройматериал');
    const hides = resources.filter(r => r.type === 'Шкура');
    const leatherTier = resources.filter(r => r.type === 'Кожа');
    const other = resources.filter(r => !['Стройматериал', 'Шкура', 'Кожа'].includes(r.type));
    
    return { construction, hides, leatherTier, other, all: resources };
  }, [storageData]);
  
  // FIXED: 2 formats support for storage usage calculation
  const storageUsage = useMemo(() => {
    if (snapshot?.capacity) {
      const used = Number(snapshot.capacity.used);
      const capacity = Number(snapshot.capacity.max);
      if (Number.isFinite(used) && Number.isFinite(capacity)) {
        return { used, capacity, percentage: capacity > 0 ? used / capacity * 100 : 0 };
      }
    }
    if (!storageData || typeof storageData !== 'object') {
      return { used: 0, capacity: 1000, percentage: 0 };
    }
    
    const maxCapacity = settlement.settlementData?.buildings?.storage?.max_capacity ?? 1000;
    
    let used = 0;
    Object.entries(storageData).forEach(([key, value]) => {
      if (CONSTRUCTION_CODES.includes(key)) {
        used += getResourceCount(value);
      }
    });
    
    const percentage = maxCapacity > 0 ? (used / maxCapacity) * 100 : 0;
    
    return { used, capacity: maxCapacity, percentage };
  }, [storageData, settlement.settlementData, snapshot]);
  
  const handleOpenTakeModal = (resource) => {
    if (pendingOperation.current) return;
    if (!canTakeResources) {
      showNotification('warning', 'Только офицеры и лидер гильдии могут забирать ресурсы со склада');
      return;
    }
    
    if (isLeatherResource(resource.id)) {
      showNotification('warning', 'Ресурсы кожи не могут быть забраны со склада');
      return;
    }
    
    setSelectedResource(resource);
    setShowTakeModal(true);
  };
  
  const handleTakeResource = async (resourceId, quantity) => {
    if (pendingOperation.current) return;
    if (!hasGuildData) return 'Вы не состоите в гильдии';
    if (!playerId) return 'Не удалось определить ID игрока';

    const session = readSession();
    const current = () => scopeRef.current === scope && isSessionCurrent(session);
    pendingOperation.current = true;
    setTakeLoading(true);
    try {
      const result = await settlementService.takeResource(guildId, playerId, resourceId, quantity);
      if (!current()) return;
      if (result.status !== 200) {
        await fetchStorageData(true);
        if (!current()) return;
        const message = result.message?.trim();
        if (!message || /^Некорректный запрос[.!]?$/i.test(message)) {
          return 'Не удалось забрать ресурсы. Проверьте остаток на складе и свободное место в инвентаре.';
        }
        return message;
      }
      setShowTakeModal(false);
      setSelectedResource(null);
      showNotification('success', result.message || 'Ресурс успешно забран');
      await refreshAllData(false);
    } finally {
      pendingOperation.current = false;
      setTakeLoading(false);
    }
  };

  const handleStoreAllConstruction = async () => {
    if (pendingOperation.current || !canStoreConstruction) return;
    if (!hasGuildData) {
      showNotification('error', 'Вы не состоите в гильдии');
      return;
    }
    if (!playerId) {
      showNotification('error', 'Не удалось определить ID игрока');
      return;
    }
    
    const constructionResources = constructionInventory;
    if (constructionResources.length === 0) {
      showNotification('info', 'У вас нет строительных материалов для складывания');
      return;
    }
    
    pendingOperation.current = true;
    setStoreAllLoading(true);
    try {
      const result = await settlementService.storeAllResources(guildId, playerId, 'construction');
      
      if (result.status === 200) {
        showNotification('success', result.message || 'Строительные материалы успешно сложены на склад');
        await refreshAllData(false);
      } else {
        showNotification('error', result.message || 'Произошла ошибка при складывании материалов');
      }
    } catch (error) {
      console.error('Error storing construction resources:', error);
      showNotification('error', 'Произошла ошибка при складывании материалов');
    } finally {
      pendingOperation.current = false;
      setStoreAllLoading(false);
    }
  };
  
  const handleStoreAllHides = async () => {
    if (pendingOperation.current || !canStoreHides) return;
    if (!hasGuildData) {
      showNotification('error', 'Вы не состоите в гильдии');
      return;
    }
    if (!playerId) {
      showNotification('error', 'Не удалось определить ID игрока');
      return;
    }
    
    const allHideResources = hidesInventory;
    
    if (allHideResources.length === 0) {
      showNotification('info', 'У вас нет шкур для складывания');
      return;
    }
    
    pendingOperation.current = true;
    setStoreHidesLoading(true);
    try {
      const result = await settlementService.storeAllResources(guildId, playerId, 'hides');
      
      if (result.status === 200) {
        showNotification('success', result.message || 'Шкуры успешно сложены на склад');
        await refreshAllData(false);
      } else {
        showNotification('error', result.message || 'Произошла ошибка при складывании шкур');
      }
    } catch (error) {
      console.error('Error storing hides:', error);
      showNotification('error', 'Произошла ошибка при складывании шкур');
    } finally {
      pendingOperation.current = false;
      setStoreHidesLoading(false);
    }
  };
  
  const constructionInventory = hasDepositContract ? constructionDepositItems : getPlayerResourcesByType.construction;
  const hidesInventory = hasDepositContract ? hidesDepositItems : [...getPlayerResourcesByType.hides, ...getPlayerResourcesByType.leatherTier];
  const sumInventory = items => items.reduce((total, item) => total + Number(item.count ?? item.amount ?? 0), 0);
  const inventoryUnavailable = hasDepositContract ? storageLoading || Boolean(storageError) : inventoryLoading || Boolean(inventoryError);
  const operationsUnavailable = mutationBusy || refreshing || storageLoading || Boolean(storageError);
  const canStoreConstruction = !operationsUnavailable && !inventoryUnavailable && (hasDepositContract
    ? canDeposit && constructionDepositItems.some(item => depositLimit(item) > 0)
    : constructionInventory.length > 0);
  const canStoreHides = !operationsUnavailable && !inventoryUnavailable && (hasDepositContract
    ? canDeposit && hidesDepositItems.some(item => depositLimit(item) > 0)
    : hidesInventory.length > 0);

  const handleOpenDeposit = category => {
    if (!canDeposit || operationsUnavailable) return;
    setDepositError(null);
    setDepositCategory(category);
  };

  const handleStoreResource = async (itemId, quantity) => {
    const item = snapshot?.deposit_items?.find(row => String(row.item_id) === itemId && row.resource_type === depositCategory);
    if (pendingOperation.current || operationsUnavailable || !canDeposit || !validDepositQuantity(quantity, item)) return;
    const session = readSession();
    const current = () => scopeRef.current === scope && isSessionCurrent(session);
    pendingOperation.current = true;
    setDepositLoading(true);
    setDepositError(null);
    try {
      const result = await settlementService.storeResource(guildId, itemId, quantity);
      if (!current()) return;
      if (result.status === 200) {
        // The reply includes the authoritative remaining inventory and capacity.
        if (!Array.isArray(result.data?.deposit_items) || !publishStorageView(result.data, true)) await fetchStorageData(true);
        if (!current()) return;
        setDepositCategory(null);
        const moved = result.data?.deposited;
        showNotification('success', moved ? `Сложено на склад: ${moved.name} × ${moved.count}` : (result.message || 'Ресурс сложен на склад'));
      } else {
        setDepositError(result.message || 'Не удалось сложить ресурс.');
        await fetchStorageData(true);
      }
    } catch (error) {
      if (current()) {
        setDepositError(error.message || 'Не удалось сложить ресурс.');
        await fetchStorageData(true);
      }
    } finally {
      pendingOperation.current = false;
      setDepositLoading(false);
    }
  };

  const hasGuildData = useMemo(() => {
    return guild.guildData && guild.guildData.has_guild;
  }, [guild.guildData]);
  
  const hasSettlementData = useMemo(() => {
    return settlement.settlementData;
  }, [settlement.settlementData]);
  
  if (!hasGuildData) {
    return (
      <Container>
        <Card className="fantasy-card">
          <Card.Body className="text-center py-5">
            <i className="fas fa-users fa-3x text-muted mb-3"></i>
            <h5 className="fantasy-text-muted mb-3">Вы не состоите в гильдии</h5>
            <p className="fantasy-text-muted mb-4">
              Для доступа к складу поселения необходимо быть членом гильдии
            </p>
          </Card.Body>
        </Card>
      </Container>
    );
  }
  
  if (!hasSettlementData) {
    return (
      <Container>
        <Card className="fantasy-card">
          <Card.Body className="text-center py-5">
            <Spinner animation="border" variant="primary" />
            <p className="mt-3 fantasy-text-muted">Загрузка данных поселения...</p>
          </Card.Body>
        </Card>
      </Container>
    );
  }
  

  return (
    <Container fluid className="castle-storage-container">
      {notification.show && (
        <Alert 
          variant={notification.type === 'success' ? 'success' : 'danger'} 
          className="position-fixed top-0 end-0 m-3" 
          style={{ zIndex: 9999 }}
          dismissible
          onClose={() => setNotification({ show: false, type: '', message: '' })}
        >
          {safeToString(notification.message)}
        </Alert>
      )}
      
      <Card className="fantasy-card mb-4">
        <Card.Header className="fantasy-card-header fantasy-card-header-success">
          <div className="d-flex justify-content-between align-items-center">
            <div>
              <div className="fantasy-text-gold mt-1">
                Использование склада (только стройматериалы): <Badge bg={storageUsage.percentage > 80 ? "danger" : storageUsage.percentage > 60 ? "warning" : "success"}>
                  {storageUsage.used.toLocaleString()} / {storageUsage.capacity.toLocaleString()}
                </Badge>
                {!canTakeResources && (
                  <span className="ms-2 text-warning">
                    <small>(Забирать могут лидер и офицеры)</small>
                  </span>
                )}
                {isOfficerOrLeader && (
                  <Badge bg={isLeader ? "danger" : "warning"} className="ms-2">
                    {safeToString(isLeader ? "Лидер гильдии" : "Офицер гильдии")}
                  </Badge>
                )}
                {hasMessenger && !isOfficerOrLeader && (
                  <Badge bg="success" className="ms-2">
                    <i className="fas fa-crown me-1"></i>
                    Гильдейский посланник
                  </Badge>
                )}
              </div>
            </div>
            <div className="d-flex gap-2">
              <Button 
                variant="outline-warning" 
                size="sm"
                onClick={() => setDebugMode(!debugMode)}
                className="fantasy-btn"
              >
                <i className="fas fa-bug me-1"></i>
                {debugMode ? 'Скрыть детали' : 'Показать детали'}
              </Button>
              <Button 
                variant="outline-info" 
                size="sm"
                onClick={refreshAllData}
                disabled={mutationBusy || refreshing || inventoryLoading || storageLoading}
                className="fantasy-btn"
              >
                {(refreshing || inventoryLoading || storageLoading) ? (
                  <Spinner animation="border" size="sm" />
                ) : (
                  <>
                    <i className="fas fa-sync me-1"></i>
                    Обновить
                  </>
                )}
              </Button>
            </div>
          </div>
        </Card.Header>
        
        <Card.Body className="fantasy-card">
          <div className="storage-summary mb-4">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <Badge bg="info" className="p-2 fantasy-badge">
                {storageUsage.used.toLocaleString()} / {storageUsage.capacity.toLocaleString()}
              </Badge>
            </div>
            <ProgressBar 
              now={storageUsage.percentage} 
              variant={storageUsage.percentage > 80 ? "danger" : storageUsage.percentage > 60 ? "warning" : "success"}
              style={{ height: "10px", borderRadius: "5px" }}
              className="mb-2"
            />
            <div className="d-flex justify-content-between">
              <small className="fantasy-text-muted">
                Использовано: {storageUsage.percentage.toFixed(1)}%
              </small>
              <small className="fantasy-text-muted">
                Свободно: {Math.max(0, storageUsage.capacity - storageUsage.used).toLocaleString()}
              </small>
            </div>
          </div>
          
          {storageError && <Alert variant="warning">{storageError} Нажмите «Обновить», чтобы повторить.</Alert>}
          {inventoryError && !hasDepositContract && <Alert variant="warning">{inventoryError}</Alert>}
          {blockedReason && <Alert variant="warning">{blockedReason}</Alert>}
          <Row className="mb-4">
            <Col md={6} className="mb-3 mb-md-0">
              <Card className="fantasy-card h-100">
                <Card.Body className="text-center">
                  <h6 className="fantasy-text-dark mb-3">
                    <i className="fas fa-boxes me-2"></i>
                    Строительные материалы
                  </h6>
                  <div className="mb-3">
                    <Badge bg="info" className="fantasy-badge p-2 mb-2 d-block">
                      {inventoryUnavailable ? 'Ресурсы не загружены' : `У вас: ${constructionInventory.length} видов`}
                    </Badge>
                    <Badge bg="success" className="fantasy-badge p-2 d-block">
                      {inventoryUnavailable ? 'Всего: —' : `Всего: ${sumInventory(constructionInventory)} шт`}
                    </Badge>
                  </div>
                  {hasDepositContract && (
                    <Button variant="success" className="fantasy-btn w-100 mb-2"
                      onClick={() => handleOpenDeposit('construction')}
                      disabled={!canDeposit || operationsUnavailable || !constructionDepositItems.length}>
                      Выбрать материалы
                    </Button>
                  )}
                  <Button 
                    variant="outline-success" 
                    onClick={handleStoreAllConstruction}
                    disabled={!canStoreConstruction}
                    className="fantasy-btn w-100"
                  >
                    {storeAllLoading ? (
                      <Spinner animation="border" size="sm" />
                    ) : (
                      <>
                        <i className="fas fa-upload me-2"></i>
                        Сложить все ресурсы
                      </>
                    )}
                  </Button>
                  {debugMode && (
                    <div className="mt-2">
                      <small className="text-muted d-block">
                        Ресурсы: {constructionInventory.map(r => `${safeToString(r.name)}(${r.count ?? r.amount})`).join(', ') || 'нет'}
                      </small>
                    </div>
                  )}
                </Card.Body>
              </Card>
            </Col>
            
            <Col md={6}>
              <Card className="fantasy-card h-100">
                <Card.Body className="text-center">
                  <h6 className="fantasy-text-dark mb-3">
                    <i className="fas fa-skin me-2"></i>
                    Шкуры и кожа
                  </h6>
                  <div className="mb-3">
                    <Badge bg="info" className="fantasy-badge p-2 mb-2 d-block">
                      {inventoryUnavailable ? 'Ресурсы не загружены' : `Всего видов: ${hidesInventory.length}`}
                    </Badge>
                    <Badge bg="success" className="fantasy-badge p-2 d-block">
                      {inventoryUnavailable ? 'Всего: —' : `Всего: ${sumInventory(hidesInventory)}`}
                    </Badge>
                  </div>
                  {hasDepositContract && (
                    <Button variant="warning" className="fantasy-btn w-100 mb-2"
                      onClick={() => handleOpenDeposit('hides')}
                      disabled={!canDeposit || operationsUnavailable || !hidesDepositItems.length}>
                      Выбрать шкуры и кожу
                    </Button>
                  )}
                  <Button 
                    variant="outline-warning" 
                    onClick={handleStoreAllHides}
                    disabled={!canStoreHides}
                    className="fantasy-btn w-100"
                  >
                    {storeHidesLoading ? (
                      <Spinner animation="border" size="sm" />
                    ) : (
                      <>
                        <i className="fas fa-upload me-2"></i>
                        Сложить все шкуры
                      </>
                    )}
                  </Button>
                  {debugMode && (
                    <div className="mt-2">
                      <small className="text-muted d-block">
                        Ресурсы: {hidesInventory.map(r => `${safeToString(r.name)}(${r.count ?? r.amount})`).join(', ') || 'нет'}
                      </small>
                    </div>
                  )}
                </Card.Body>
              </Card>
            </Col>
          </Row>
          
          <Row className="mb-4">
            <Col md={3}>
              <Card className="fantasy-card h-100">
                <Card.Body className="text-center">
                  <div className="fantasy-text-dark fs-4 fw-bold">
                    {getStorageResourcesByType.all.length}
                  </div>
                  <div className="fantasy-text-muted">Всего ресурсов</div>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="fantasy-card h-100">
                <Card.Body className="text-center">
                  <div className="fantasy-text-dark fs-4 fw-bold">
                    {getStorageResourcesByType.construction.length}
                  </div>
                  <div className="fantasy-text-muted">Стройматериалы</div>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="fantasy-card h-100">
                <Card.Body className="text-center">
                  <div className="fantasy-text-dark fs-4 fw-bold">
                    {getStorageResourcesByType.hides.length}
                  </div>
                  <div className="fantasy-text-muted">Шкуры</div>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="fantasy-card h-100">
                <Card.Body className="text-center">
                  <div className="fantasy-text-dark fs-4 fw-bold">
                    {getStorageResourcesByType.leatherTier.length + getStorageResourcesByType.other.length}
                  </div>
                  <div className="fantasy-text-muted">Прочие ресурсы</div>
                </Card.Body>
              </Card>
            </Col>
          </Row>
          
          {!canTakeResources && (
            <Alert variant="warning" className="fantasy-alert mb-3">
              <i className="fas fa-exclamation-triangle me-2"></i>
              Ваша роль: <Badge bg="secondary">{safeToString(playerRole || 'участник')}</Badge>. 
              Только офицеры и лидер гильдии могут забирать ресурсы со склада.
            </Alert>
          )}

          {isOfficerOrLeader && (
            <Alert variant="info" className="fantasy-alert mb-3">
              <i className="fas fa-info-circle me-2"></i>
              Ваша роль: <Badge bg={isLeader ? "danger" : "warning"}>{safeToString(isLeader ? "Лидер гильдии" : "Офицер гильдии")}</Badge>. 
              Вы можете забирать ресурсы со склада.
            </Alert>
          )}

          {hasMessenger && !isOfficerOrLeader && (
            <Alert variant="success" className="fantasy-alert mb-3">
              <i className="fas fa-check-circle me-2"></i>
              У вас есть улучшение <Badge bg="success">«Гильдейский посланник»</Badge>. 
              Оно позволяет взаимодействовать со складом из любой локации (если вы не в бою).
            </Alert>
          )}
          
          {getStorageResourcesByType.all.length > 0 ? (
            <>
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h6 className="fantasy-text-dark mb-0">
                  <i className="fas fa-cubes me-2"></i>
                  Ресурсы на складе ({getStorageResourcesByType.all.length})
                  <small className="ms-2 text-muted">
                    <i className="fas fa-info-circle me-1"></i>
                    Ресурсы кожи (T1-T3) не могут быть забраны
                  </small>
                </h6>
                <div>
                  <small className="fantasy-text-muted">
                    Сортировка по количеству
                  </small>
                </div>
              </div>
              <div className="table-responsive">
                <Table hover className="fantasy-table">
                  <thead>
                    <tr>
                      <th>Ресурс</th>
                      <th>Тип</th>
                      <th>Количество</th>
                      <th className="text-center">Действия</th>
                    </tr>
                  </thead>
                  <tbody>
                    {getStorageResourcesByType.all
                      .sort((a, b) => b.amount - a.amount)
                      .map((resource) => {
                        const resourcePercentage = (resource.amount / storageUsage.used) * 100;
                        const badgeColor = getResourceBadgeColor(resource.id);
                        const isLeather = isLeatherResource(resource.id);
                        const isConstruction = isConstructionResource(resource.id);
                        
                        return (
                          <tr key={resource.id} className="align-middle">
                            <td className="fantasy-text-dark">
                              <div>
                                {safeToString(resource.name)}
                                {isLeather && (
                                  <Badge bg="danger" className="ms-2" size="sm" title="Недоступно для забора">
                                    <i className="fas fa-ban me-1"></i>
                                    Не забирается
                                  </Badge>
                                )}
                                {isConstruction && (
                                  <Badge bg="info" className="ms-2" size="sm" title="Учитывается в использовании склада">
                                    <i className="fas fa-ruler-combined me-1"></i>
                                    Учитывается
                                  </Badge>
                                )}
                              </div>
                              <small className="fantasy-text-muted">ID: {safeToString(resource.id)}</small>
                            </td>
                            <td>
                              <Badge 
                                bg={badgeColor}
                                className="fantasy-badge p-2"
                              >
                                {safeToString(resource.type)}
                              </Badge>
                            </td>
                            <td>
                              <div className="d-flex align-items-center">
                                <Badge bg="secondary" className="fantasy-badge p-2 me-2">
                                  {safeToString(resource.amount.toLocaleString())}
                                </Badge>
                                <div className="flex-grow-1">
                                  {isConstruction ? (
                                    <>
                                      <ProgressBar 
                                        now={resourcePercentage} 
                                        variant="info"
                                        style={{ height: "6px", borderRadius: "3px" }}
                                      />
                                      <small className="fantasy-text-muted d-block mt-1">
                                        {resourcePercentage.toFixed(1)}% от строительных материалов
                                      </small>
                                    </>
                                  ) : (
                                    <small className="fantasy-text-muted d-block mt-1">
                                      <i className="fas fa-info-circle me-1"></i>
                                      Не учитывается в использовании склада
                                    </small>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="text-center">
                              {!isLeather && (
                                <Button 
                                  variant="outline-primary" 
                                  size="sm"
                                  onClick={() => handleOpenTakeModal(resource)}
                                  disabled={!canTakeResources || operationsUnavailable}
                                  title={canTakeResources ? "Забрать ресурс" : "Только для офицеров и лидера гильдии"}
                                  className="fantasy-btn"
                                  style={{ minWidth: "100px" }}
                                >
                                  <i className="fas fa-download me-1"></i>
                                  Забрать
                                </Button>
                              )}
                              {isLeather && (
                                <span className="text-muted" title="Ресурсы кожи не могут быть забраны">
                                  <i className="fas fa-ban me-1"></i>
                                  Недоступно
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </Table>
              </div>
            </>
          ) : (
            <div className="text-center py-4">
              <i className="fas fa-box-open fa-3x text-muted mb-3"></i>
              <p className="fantasy-text-muted">Склад пуст</p>
              {!refreshing && (
                <Button 
                  variant="outline-secondary" 
                  size="sm"
                  onClick={refreshAllData}
                  disabled={mutationBusy || storageLoading}
                  className="fantasy-btn mt-2"
                >
                  <i className="fas fa-sync me-1"></i>
                  Обновить
                </Button>
              )}
            </div>
          )}
        </Card.Body>
      </Card>
      
      {depositCategory && (
        <SettlementDepositModal
          key={`${scope}/${depositCategory}`}
          category={depositCategory}
          items={depositCategory === 'construction' ? constructionDepositItems : hidesDepositItems}
          capacity={storageUsage}
          canDeposit={canDeposit && !storageError}
          blockedReason={blockedReason || storageError}
          loading={depositLoading || storageLoading}
          error={depositError}
          onClose={() => {
            if (!pendingOperation.current) setDepositCategory(null);
          }}
          onDeposit={handleStoreResource}
          getResourceName={getResourceName}
        />
      )}
      <TakeResourceModal
        show={showTakeModal}
        onClose={() => {
          setShowTakeModal(false);
          setSelectedResource(null);
        }}
        resource={selectedResource && {
          ...selectedResource,
          amount: getResourceCount(storageData[selectedResource.id])
        }}
        limit={snapshot?.withdrawal_limits?.[selectedResource?.id]}
        onTake={handleTakeResource}
        loading={takeLoading}
        canTake={canTakeResources}
      />
    </Container>
  );
});

export default SettlementStorage;
