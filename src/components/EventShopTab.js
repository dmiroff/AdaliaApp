import React, {useEffect, useRef, useState} from 'react';
import {Alert, Badge, Button, Card, Col, Form, Modal, Row, Spinner, Tab, Tabs} from 'react-bootstrap';
import {eventShopPurchase, getCurrentEventShop} from '../http/eventShopApi';
import EventShopHistory from './EventShopHistory';
import ItemFilters from './ItemFilters';
import {emptyBrowse, productFields, productSorts} from '../utils/itemBrowseFields';
import {browseLocalItems, itemFilterOptions} from '../utils/localItemBrowse';

const requestId = () => window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const autumnCurrency = {name: 'Осколки Некрополя', emoji: '💀'};
const winterCurrency = {name: 'Снег', emoji: '❄️'};
const unavailableWinterShop = {
  event_type: 'winter', event_name: 'Зимняя лавка Фаргоса', currency: winterCurrency,
  balance: null, products: [], available: false, historyAvailable: false,
};

function normalizeShops(data) {
  // The old backend sends only the autumn catalogue at the top level.
  const catalogues = Array.isArray(data?.shops) && data.shops.length
    ? data.shops : [{...data, event_type: data?.event_type || 'autumn'}];
  const shops = catalogues.filter(shop => shop?.event_type).map(shop => ({
    ...shop,
    currency: shop.currency || (shop.event_type === 'winter' ? winterCurrency : autumnCurrency),
    products: Array.isArray(shop.products) ? shop.products : [],
  }));
  if (!shops.some(shop => shop.event_type === 'winter')) shops.push(unavailableWinterShop);
  return shops;
}

const shopAvailable = shop => Boolean(shop && shop.available !== false && Number.isFinite(shop.balance) &&
  (shop.event_type !== 'winter' || shop.event_id != null));
const productAvailable = product => !product.purchased && product.available !== false &&
  Number.isFinite(product.price) && product.price >= 0;
const priceUnit = shop => shop?.currency?.price_unit ||
  (shop?.event_type === 'winter' ? 'снега' : shop?.event_type === 'autumn' ? 'осколков Некрополя' : shop?.currency?.name || 'валюты события');

function artworkPath(path) {
  if (typeof path !== 'string' || path.includes('..')) return '';
  const cleanPath = path.replace(/^\/assets\//, '');
  return /^Images\/[\s\S]+\.(?:png|webp|jpe?g|gif)$/i.test(cleanPath)
    ? `/assets/${cleanPath}` : '';
}

function ShopArtwork({path, name, height = 140}) {
  const original = artworkPath(path);
  const preferred = original.replace(/\.(png|jpe?g)$/i, '.webp');
  const [src, setSrc] = useState(preferred);
  if (!src) return null;
  return <img src={src} alt={name} decoding="async" className="img-fluid rounded w-100 mb-2"
    style={{maxHeight: height, objectFit: 'contain'}} onError={() => setSrc(current => current === original ? '' : original)} />;
}

export default function EventShopTab() {
  const [shops, setShops] = useState(null);
  const [activeShop, setActiveShop] = useState('autumn');
  const [browse, setBrowse] = useState(emptyBrowse);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [selected, setSelected] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [description, setDescription] = useState('');
  const [contacts, setContacts] = useState('');
  const [busy, setBusy] = useState(false);
  const [receiptKey, setReceiptKey] = useState(0);
  const [id, setId] = useState('');
  const purchaseInFlight = useRef(false);
  const mounted = useRef(false);
  const shop = shops?.find(catalogue => catalogue.event_type === activeShop);
  const selectedShop = selected && shops?.find(catalogue => catalogue.event_type === selected.shopType);

  useEffect(() => {
    mounted.current = true;
    let alive = true;
    getCurrentEventShop().then(data => {
      if (!alive) return;
      const catalogues = normalizeShops(data);
      setShops(catalogues);
      const winter = catalogues.find(catalogue => catalogue.event_type === 'winter');
      const autumn = catalogues.find(catalogue => catalogue.event_type === 'autumn');
      setActiveShop(shopAvailable(winter) ? 'winter' : autumn?.event_type || catalogues[0]?.event_type || 'autumn');
    }).catch(err => {if (alive) setError(err.response?.data?.detail || 'Не удалось загрузить магазин');});
    return () => {alive = false; mounted.current = false;};
  }, []);

  const switchShop = eventType => {
    if (busy || purchaseInFlight.current || eventType === activeShop) return;
    setActiveShop(eventType); setBrowse(emptyBrowse()); setSelected(null);
    setError(''); setSuccess('');
  };

  const choose = product => {
    if (!shopAvailable(shop) || !productAvailable(product) || shop.balance < product.price || busy) return;
    setSelected({...product, shopType: shop.event_type}); setQuantity(1); setDescription(''); setContacts('');
    setError(''); setId(requestId());
  };
  const custom = selected?.type === 'cosmetic_selectable';
  const total = (selected?.price || 0) * quantity;
  const validQuantity = Number.isInteger(quantity) && quantity >= 1 && quantity <= (selected?.max_quantity || 1);
  const canConfirm = Boolean(selected && shopAvailable(selectedShop) && productAvailable(selected) &&
    validQuantity && total <= selectedShop.balance && (!custom || description.trim()));
  const confirm = async () => {
    if (busy || purchaseInFlight.current || !canConfirm) return;
    purchaseInFlight.current = true;
    setBusy(true); setError('');
    try {
      const result = await eventShopPurchase(selected.id, selected.type, quantity, {
        request_id: id,
        ...(selected.shopType === 'winter' ? {event_type: 'winter', event_id: selectedShop.event_id} : {}),
        ...(custom ? {custom_image_request: description.trim(), player_contacts: contacts.trim()} : {})
      });
      if (!mounted.current) return;
      setSuccess(result.message);
      setShops(previous => previous.map(catalogue => {
        if (catalogue.event_type !== selected.shopType) return catalogue;
        const freshShop = result.data.shop;
        if (freshShop?.event_type === catalogue.event_type) return {...catalogue, ...freshShop};
        return {...catalogue, balance: result.data.remaining_currency,
          products: result.data.products || catalogue.products.map(product => product.id === selected.id && product.type === 'permanent'
            ? {...product, purchased: true} : product)};
      }));
      setSelected(null); setReceiptKey(key => key + 1);
      // Re-read winter stock after a purchase. An idempotent receipt may
      // describe an earlier balance and portrait ownership on a retry.
      if (selected.shopType === 'winter') {
        try {
          const updated = normalizeShops(await getCurrentEventShop());
          if (mounted.current) setShops(updated);
        } catch {
          if (mounted.current) setError('Покупка завершена. Не удалось обновить ассортимент лавки.');
        }
      }
    } catch (err) {if (mounted.current) setError(err.message || 'Не удалось завершить покупку');}
    finally {purchaseInFlight.current = false; if (mounted.current) setBusy(false);}
  };

  const products = shop?.products || [];
  const showFilters = shop?.event_type !== 'winter' || products.length > 6;
  const filteredProducts = showFilters ? browseLocalItems(products, browse) : products;
  const arts = Array.isArray(shop?.arts) ? shop.arts : [];
  const available = shopAvailable(shop);
  const unavailableMessage = shop?.unavailable_reason || shop?.message || 'Зимняя лавка сейчас недоступна.';
  const insufficient = shop?.event_type === 'winter' ? 'Не хватает снега' : 'Не хватает осколков';

  return <div className="fantasy-paper content-overlay p-3">
    {shops && shops.length > 1 && <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Лавки событий">
      {shops.map(catalogue => <Button key={catalogue.event_type} type="button" size="sm"
        variant={activeShop === catalogue.event_type ? 'primary' : 'outline-secondary'}
        style={{flex: '1 1 40%', ...(activeShop === catalogue.event_type && {
          outline: '2px solid var(--color-menu-border)', outlineOffset: 2, fontWeight: 700,
        })}}
        aria-pressed={activeShop === catalogue.event_type} disabled={busy}
        onClick={() => switchShop(catalogue.event_type)}>
        {catalogue.event_type === 'winter' ? '❄️ Зимняя лавка' : catalogue.event_type === 'autumn' ? '🍂 Осенняя лавка' : catalogue.event_name}
      </Button>)}
    </div>}
    <h2 className="fantasy-text-dark">{shop?.event_name || 'Магазин события'}</h2>
    {error && <Alert variant="danger" role="alert">{error}</Alert>}
    {success && <Alert variant="success" role="status" dismissible onClose={() => setSuccess('')}>{success}</Alert>}
    {!shops && !error && <Spinner animation="border" role="status"><span className="visually-hidden">Загрузка магазина</span></Spinner>}
    {shop && <>
      {shop.balance != null && <Badge bg="secondary" className="my-3 p-2">{shop.currency.emoji} {shop.currency.name}: {shop.balance}</Badge>}
      {!available && <Alert variant="info">{unavailableMessage}</Alert>}
      <Tabs key={shop.event_type} defaultActiveKey="shop" mountOnEnter unmountOnExit>
        <Tab eventKey="shop" title="Товары">
          {products.length > 0 && showFilters && <ItemFilters initialValue={browse} label="Фильтры магазина события" fields={productFields} categories={[]}
            options={itemFilterOptions(products)} sorts={productSorts} onApply={setBrowse} disabled={busy}
            result={`Найдено: ${filteredProducts.length} из ${products.length}`} />}
          {available && filteredProducts.length === 0 && <p>{products.length ? 'Товары не найдены.' : 'Товары пока недоступны.'}</p>}
          <Row className="g-3 mt-1">{filteredProducts.map(product => <Col xs={12} md={6} key={product.id}>
            <Card className="fantasy-card h-100"><Card.Body className="d-flex flex-column">
              <ShopArtwork key={product.image_path || product.image} path={product.image_path || product.image} name={product.name} />
              <Card.Title>{!artworkPath(product.image) && product.image} {product.name}</Card.Title>
              <Card.Text>{product.description}</Card.Text>
              <p className="fantasy-text-dark">{Number.isFinite(product.price) ? `${product.price.toLocaleString('ru-RU')} ${priceUnit(shop)}` : 'Цена пока недоступна'}</p>
              {product.available === false && product.unavailable_reason && <p className="small">{product.unavailable_reason}</p>}
              <Button className="mt-auto" onClick={() => choose(product)} disabled={busy || !available || !productAvailable(product) || shop.balance < product.price}>
                {product.purchased ? 'Приобретено' : !available ? 'Лавка закрыта' : !productAvailable(product) ? 'Недоступно' : shop.balance < product.price ? insufficient : 'Купить'}
              </Button>
            </Card.Body></Card>
          </Col>)}</Row>
          {arts.length > 0 && <section className="mt-3" aria-label="Образы лавки">
            <h3 className="h5 fantasy-text-dark">Образы лавки</h3>
            <Row className="g-2 mb-3">{arts.map(art => <Col xs={6} md={4} key={art.id ?? art.path}>
              <Card className="fantasy-card h-100 text-center"><Card.Body className="p-2">
                <ShopArtwork key={art.path} path={art.path} name={art.name} height={160} />
                <div className="small">{art.name}</div>
                {art.owned && <Badge bg="secondary" className="mt-1">В коллекции</Badge>}
              </Card.Body></Card>
            </Col>)}</Row>
          </section>}
        </Tab>
        <Tab eventKey="history" title="История покупок"><div className="mt-3">
          {shop.historyAvailable === false ? <p>История зимней лавки пока недоступна.</p> :
            <EventShopHistory key={`${shop.event_type}-${receiptKey}`} eventType={shop.event_type} eventId={shop.event_id} />}
        </div></Tab>
      </Tabs>
    </>}
    <Modal show={!!selected} onHide={() => !busy && setSelected(null)} centered backdrop={busy ? 'static' : true} keyboard={!busy}>
      <Modal.Header closeButton={!busy}><Modal.Title>{selected?.name}</Modal.Title></Modal.Header>
      <Modal.Body>
        <p>{selected?.description}</p>
        {selected?.max_quantity > 1 && <Form.Group className="mb-3" controlId="event-shop-quantity">
          <Form.Label>Количество</Form.Label><Form.Control type="number" min="1" max={selected.max_quantity}
            value={quantity} disabled={busy} onChange={event => setQuantity(Number(event.target.value))} />
        </Form.Group>}
        {custom && <>
          <Form.Group className="mb-3" controlId="event-shop-description"><Form.Label>Описание желаемого арта</Form.Label>
            <Form.Control as="textarea" rows={4} maxLength={4000} value={description} disabled={busy}
              onChange={event => setDescription(event.target.value)} required />
            <Form.Text>Обычное изображение без анимации. После покупки заказ передаётся администрации.</Form.Text>
          </Form.Group>
          <Form.Group controlId="event-shop-contacts"><Form.Label>Контакт для связи (необязательно)</Form.Label>
            <Form.Control maxLength={500} value={contacts} disabled={busy} onChange={event => setContacts(event.target.value)} />
          </Form.Group>
        </>}
        <p className="mt-3 mb-0">Итого: {total.toLocaleString('ru-RU')} {priceUnit(selectedShop)}</p>
        {error && <Alert variant="danger" className="mt-3 mb-0">{error}</Alert>}
      </Modal.Body>
      <Modal.Footer><Button variant="secondary" disabled={busy} onClick={() => setSelected(null)}>Отмена</Button>
        <Button onClick={confirm} disabled={busy || !canConfirm}>
          {busy ? 'Покупка…' : 'Подтвердить покупку'}
        </Button>
      </Modal.Footer>
    </Modal>
  </div>;
}
