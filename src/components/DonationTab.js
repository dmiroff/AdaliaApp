import React, { useState, useContext, useEffect, useRef, useCallback } from 'react';
import ItemFilters from './ItemFilters';
import {emptyBrowse, productFields, productSorts} from '../utils/itemBrowseFields';
import {browseLocalItems, itemFilterOptions} from '../utils/localItemBrowse';
import { SPELL_BOOK_PRICE, SPELL_BOOK_PRODUCT_ID } from '../utils/spellBook';
import { ABILITY_ORDER_PRICE, ABILITY_ORDER_PRODUCT_ID } from './AbilityOrder';
import { observer } from "mobx-react-lite";
import { Row, Col, Card, Button, Badge, Alert, Modal, Spinner, Form, Tabs, Tab } from "react-bootstrap";
import { Context } from "../index";
import GetDataById from "../http/GetData";
import { 
  premiumPurchase, 
  createPaymentOrder,
  checkPaymentStatus,
  getAbodeTransferOptions,
  performAbodeTransfer
} from "../http/premiumApi";

import HeadContractPanel from './HeadContractPanel';
import {readSession, isSessionCurrent} from '../http/session';
import {purchaseOrder, completePurchaseOrder} from '../utils/pendingPurchase';

const DonationTab = observer(() => {
  const { user } = useContext(Context);
  const ownerId = user.user?.id || readSession().id;
  const alive = useRef(false);
  const lifecycle = useRef(0);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [playerData, setPlayerData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [delay, setDelay] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [customRequest, setCustomRequest] = useState("");
  const [newName, setNewName] = useState("");
  const [purchasing, setPurchasing] = useState(false);
  const purchaseInFlight = useRef(false);
  const [activeTab, setActiveTab] = useState("premium");
  const [browse, setBrowse] = useState(emptyBrowse);
  const [selectedWeapon, setSelectedWeapon] = useState("");
  const [transferOptions, setTransferOptions] = useState(null);
  const [selectedAbode, setSelectedAbode] = useState("");
  const [ritualLoading, setRitualLoading] = useState(false);

  // Состояния для пополнения
  const [showTopUpModal, setShowTopUpModal] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState(100);
  const [processingTopUp, setProcessingTopUp] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [pendingPaymentId, setPendingPaymentId] = useState(null);
  const paymentChecked = useRef(false);

  // Список доступного оружия для набора новичка
  const weaponOptions = [
    "кинжал+2", "меч+2", "клеймор+2", "топор+2", "секира+2", "алебарда+2",
    "молот+2", "кувалда+2", "метательные кинжалы+2", "пилум+2", "кастет+2",
    "копьё+2", "короткий лук+2", "составной лук+2", "арбалет+2", "посох+2"
  ];

  // Загрузка данных игрока
  const fetchPlayer = useCallback(async () => {
    const session = readSession(), revision = lifecycle.current;
    try {
      const playerDataResponse = await GetDataById();
      if (!alive.current || revision !== lifecycle.current || !isSessionCurrent(session)) return;
      setPlayerData(playerDataResponse.data);
      user.setPlayer(playerDataResponse.data);
      setLoading(false);
    } catch (err) {
      if (!alive.current || revision !== lifecycle.current || !isSessionCurrent(session)) return;
      console.error("Ошибка загрузки данных игрока:", err);
      setError("Не удалось загрузить данные игрока");
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    alive.current = true;
    lifecycle.current += 1;
    purchaseInFlight.current = false;
    setPurchasing(false);
    setPlayerData(null); setLoading(true);
    setSelectedProduct(null); setShowConfirmModal(false); setError(''); setSuccess('');
    fetchPlayer();
    return () => {alive.current = false; lifecycle.current += 1;};
  }, [fetchPlayer, ownerId]);

  const fetchTransferOptions = useCallback(async () => {
    const session = readSession(), revision = lifecycle.current;
    try {
      const result = await getAbodeTransferOptions();
      if (!alive.current || revision !== lifecycle.current || !isSessionCurrent(session)) return;
      setTransferOptions(result.data);
      const eligible = result.data?.options?.find(option => option.can_transfer);
      setSelectedAbode(current => current || eligible?.dungeon_key || "");
    } catch (err) {
      console.error("Ошибка загрузки ритуала открытия проходов:", err);
    }
  }, []);

  useEffect(() => {
    if (playerData) fetchTransferOptions();
  }, [playerData, fetchTransferOptions]);

  useEffect(() => {
    if (playerData) {
      const timer = setTimeout(() => setDelay(true), 1000);
      return () => clearTimeout(timer);
    }
  }, [playerData]);

  // Подгружаем скрипт виджета Т-Банка
  useEffect(() => {
    if (!document.querySelector('script[src*="tinkoff_v2.js"]')) {
      const script = document.createElement('script');
      script.src = 'https://securepay.tinkoff.ru/html/payForm/js/tinkoff_v2.js';
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  // Проверка статуса платежа после возврата с оплаты
  useEffect(() => {
    const storedPaymentId = sessionStorage.getItem('pendingPaymentId');
    if (storedPaymentId && !paymentChecked.current) {
      paymentChecked.current = true;
      setPendingPaymentId(storedPaymentId);
      sessionStorage.removeItem('pendingPaymentId');
    }
  }, []);

  useEffect(() => {
    if (pendingPaymentId) {
      const verifyPayment = async () => {
        setCheckingPayment(true);
        try {
          const data = await checkPaymentStatus(pendingPaymentId);
          if (data.status === 'success') {
            setSuccess(`Баланс пополнен на ${data.amount} 💎!`);
            await fetchPlayer();
            if (user.updatePlayerData) user.updatePlayerData();
          } else if (data.status === 'failed' || data.status === 'cancelled') {
            setError('Платёж не прошёл. Попробуйте снова.');
          }
        } catch (err) {
          console.error('Ошибка проверки статуса платежа:', err);
          setError('Не удалось проверить статус платежа');
        } finally {
          setCheckingPayment(false);
          setPendingPaymentId(null);
        }
      };
      verifyPayment();
    }
  }, [pendingPaymentId, fetchPlayer, user]);

  // Список товаров с категориями
  const donationProducts = [
    {
      id: ABILITY_ORDER_PRODUCT_ID,
      name: "⚡ Порядок умений",
      description: "Выбирайте порядок классовых, оружейных и знаковых умений в бою",
      price: ABILITY_ORDER_PRICE,
      currency: "💎",
      features: ["Разовая покупка", "Настройка в разделе «Персонаж → Умения»", "Действует в боте и игровом чате"],
      purchased: playerData?.upgrades?.includes("Порядок умений") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: SPELL_BOOK_PRODUCT_ID,
      name: "📖 Книга заклинаний",
      description: "Записывайте именованные наборы и восстанавливайте их после сброса заклинаний",
      price: SPELL_BOOK_PRICE,
      currency: "💎",
      features: ["Разовая покупка", "Восстановление с проверкой изученных знаков", "Сортировка в разделе «Персонаж → Магия»"],
      purchased: playerData?.upgrades?.includes("Книга заклинаний") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 31,
      name: "🎒 Подсумок для зелий",
      description: "Закрепите до пяти видов зелий в начале списка питья и броска в бою",
      price: 200,
      currency: "💎",
      features: ["Разовая покупка навсегда", "Настраивается вне боя через «Инвентарь» → «Подсумок» в боте"],
      purchased: playerData?.upgrades?.includes("Подсумок для зелий") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 30,
      name: "⭐ Избранное",
      description: "Отмечайте важные вещи, чтобы случайно не продать и не передать их",
      price: 200,
      currency: "💎",
      features: ["Разовая покупка навсегда", "Защита от продажи и передачи, включая массовые действия", "Отметка действует на всю стопку предмета", "Фильтр избранного в инвентаре приложения", "Отметку можно снять в любой момент"],
      purchased: playerData?.upgrades?.includes("Избранное") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 29,
      name: "✍️ Смена ника",
      description: "Выберите новое имя персонажа по обычным правилам создания",
      price: 200,
      currency: "💎",
      features: ["200 далеонов за каждую смену", "Свободное имя длиной от 1 до 29 символов", "Те же правила, что при создании персонажа", "Доступно вне боя"],
      purchased: false,
      type: "rename",
      category: "premium"
    },
    {
      id: 28,
      name: "🏠 Домашний посланник",
      description: "Складывайте и забирайте вещи из своего дома через приложение, находясь в другой локации",
      price: 500,
      currency: "💎",
      features: ["Разовая покупка навсегда", "Удалённое получение и складывание вещей в домашнее хранилище", "Обычная вместимость домашнего сундука сохраняется", "Недоступно в бою, погоне, во время отдыха и погибшему персонажу"],
      purchased: playerData?.upgrades?.includes("Домашний посланник") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 27,
      name: "⚔️ Боевой ритм",
      description: "Повторяйте выбранное действие по одной цели, пока хватает ресурсов",
      price: 300,
      currency: "💎",
      features: [
        "Разовая покупка навсегда",
        "В бою: Н 3 — три действия всего, Н 1 — одиночное действие",
        "Каждая атака, умение или заклинание расходует свои ресурсы",
        "Без дополнительного усиления урона"
      ],
      purchased: playerData?.upgrades?.includes("Боевой ритм") || false,
      type: "permanent",
      category: "premium"
    },
    // Премиум товары (категория premium)
    {
      id: 1,
      name: "💰 Торговец",
      description: "Постоянный доступ к аукциону, бирже и скупке",
      price: 200,
      currency: "💎",
      features: ["Доступ к торговле вне аукциона"],
      purchased: playerData?.upgrades?.includes("Торговец") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 2,
      name: "🐎 Рысак",
      description: "Верный спутник для ускоренного перемещения между локациями",
      price: 500,
      currency: "💎",
      features: ["Быстрые перемещения"],
      purchased: playerData?.upgrades?.includes("Рысак") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 3,
      name: "🌾 Пожинатель на 7 дней",
      description: "Получите игровой опыт нового уровня",
      price: 300,
      currency: "💎",
      features: ["+50% к опыту", "+50% к шансам выпадения предметов", "Отдых после боя"],
      purchased: false,
      type: "premium",
      duration_days: 7,
      category: "premium"
    },
    {
      id: 4,
      name: "🌾 Пожинатель на 30 дней",
      description: "Исследуйте просторы Адалии с легкостью",
      price: 1000,
      currency: "💎",
      features: ["+50% к опыту", "+50% к шансам выпадения предметов", "Отдых после боя"],
      purchased: false,
      type: "premium", 
      duration_days: 30,
      category: "premium"
    },
    {
      id: 5,
      name: "🌀 Камень забвения",
      description: "Магический камень, позволяющий сбросить характеристики предмета",
      price: 50,
      currency: "💎",
      features: ["Сброс всех характеристик предмета"],
      purchased: false,
      type: "consumable",
      maxQuantity: 100,
      category: "premium"
    },
    {
      id: 6,
      name: "👁️ Глаз добытчика",
      description: "Автоматический сбор тайников и разделка",
      price: 300,
      currency: "💎",
      features: ["Автоматический сбор тайников и разделка"],
      purchased: playerData?.upgrades?.includes("Глаз добытчика") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 7,
      name: "🏰 Гильдейский посланник",
      description: "Взаимодействие со складом замка/поселения из любой локации",
      price: 2000,
      currency: "💎",
      features: ["Взаимодействие со складом замка/поселения из любой локации"],
      purchased: playerData?.upgrades?.includes("Гильдейский посланник") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 8,
      name: "🎨 Арт персонажа на заказ",
      description: "Уникальный арт вашего персонажа",
      price: 1500,
      currency: "💎",
      features: ["Индивидуальный арт персонажа"],
      purchased: false,
      type: "custom",
      requiresSelection: true,
      selectionPlaceholder: "Опишите вашего персонажа: расу, пол, класс, одежду, позу, фон, детали...",
      selectionMinLength: 20,
      category: "premium"
    },
    {
      id: 9,
      name: "✨ Анимированный образ персонажа",
      description: "Живой анимированный портрет вашего персонажа с эффектами",
      price: 3000,
      currency: "💎",
      features: ["Анимированный образ", "Уникальные эффекты"],
      purchased: false,
      type: "custom",
      requiresSelection: true,
      selectionPlaceholder: "Опишите желаемый образ для анимации: внешность, одежда, анимации, эффекты...",
      selectionMinLength: 20,
      category: "premium"
    },
    // Новичковые товары (категория beginner)
    {
      id: 10,
      name: "🎁 Набор новичка",
      description: "Стартовый набор: оружие +2 на выбор, два кольца +2, кожаные ботинки +2, осёл и золото на 50 далеонов по курсу",
      price: 100,
      currency: "💎",
      features: ["Оружие +2 на выбор", "Кольцо +2 — 2 шт.", "Кожаные ботинки +2", "Питомец: осёл", "Золото"],
      purchased: playerData?.upgrades?.includes("Набор новичка") || false,
      type: "beginner_pack",
      upgrade_key: "Набор новичка",
      category: "beginner",
      requiresWeaponSelection: true,
      weaponOptions: weaponOptions
    },
    {
      id: 11,
      name: "🔥 Постижение Огня",
      description: "Усиливает заклинания огня",
      price: 300,
      currency: "💎",
      features: ["+10 к знаку Огня"],
      purchased: playerData?.upgrades?.includes("Постижение Огня") || false,
      type: "beginner_pack",
      upgrade_key: "Постижение Огня",
      sign_key: "sign_fire",
      category: "beginner"
    },
    {
      id: 12,
      name: "❄️ Постижение Льда",
      description: "Усиливает заклинания льда",
      price: 300,
      currency: "💎",
      features: ["+10 к знаку Льда"],
      purchased: playerData?.upgrades?.includes("Постижение Льда") || false,
      type: "beginner_pack",
      upgrade_key: "Постижение Льда",
      sign_key: "sign_ice",
      category: "beginner"
    },
    {
      id: 13,
      name: "⚡ Постижение Молнии",
      description: "Усиливает заклинания молнии",
      price: 300,
      currency: "💎",
      features: ["+10 к знаку Молнии"],
      purchased: playerData?.upgrades?.includes("Постижение Молнии") || false,
      type: "beginner_pack",
      upgrade_key: "Постижение Молнии",
      sign_key: "sign_electric",
      category: "beginner"
    },
    {
      id: 14,
      name: "💨 Постижение Ветра",
      description: "Усиливает заклинания ветра",
      price: 300,
      currency: "💎",
      features: ["+10 к знаку Ветра"],
      purchased: playerData?.upgrades?.includes("Постижение Ветра") || false,
      type: "beginner_pack",
      upgrade_key: "Постижение Ветра",
      sign_key: "sign_wind",
      category: "beginner"
    },
    {
      id: 15,
      name: "🗻 Постижение Камня",
      description: "Усиливает заклинания камня",
      price: 300,
      currency: "💎",
      features: ["+10 к знаку Камня"],
      purchased: playerData?.upgrades?.includes("Постижение Камня") || false,
      type: "beginner_pack",
      upgrade_key: "Постижение Камня",
      sign_key: "sign_stone",
      category: "beginner"
    },
    {
      id: 16,
      name: "👑 Постижение Власти",
      description: "Усиливает заклинания власти",
      price: 300,
      currency: "💎",
      features: ["+10 к знаку Власти"],
      purchased: playerData?.upgrades?.includes("Постижение Власти") || false,
      type: "beginner_pack",
      upgrade_key: "Постижение Власти",
      sign_key: "sign_power",
      category: "beginner"
    },
    {
      id: 17,
      name: "🎵 Постижение Звука",
      description: "Усиливает заклинания звука",
      price: 300,
      currency: "💎",
      features: ["+10 к знаку Звука"],
      purchased: playerData?.upgrades?.includes("Постижение Звука") || false,
      type: "beginner_pack",
      upgrade_key: "Постижение Звука",
      sign_key: "sign_sound",
      category: "beginner"
    },
    {
      id: 18,
      name: "🌿 Постижение Жизни",
      description: "Усиливает заклинания жизни",
      price: 300,
      currency: "💎",
      features: ["+10 к знаку Жизни"],
      purchased: playerData?.upgrades?.includes("Постижение Жизни") || false,
      type: "beginner_pack",
      upgrade_key: "Постижение Жизни",
      sign_key: "sign_life",
      category: "beginner"
    },
    {
      id: 19,
      name: "✨ Постижение Света",
      description: "Усиливает заклинания света",
      price: 300,
      currency: "💎",
      features: ["+10 к знаку Света"],
      purchased: playerData?.upgrades?.includes("Постижение Света") || false,
      type: "beginner_pack",
      upgrade_key: "Постижение Света",
      sign_key: "sign_light",
      category: "beginner"
    },
    {
      id: 20,
      name: "🌑 Постижение Тьмы",
      description: "Усиливает заклинания тьмы",
      price: 300,
      currency: "💎",
      features: ["+10 к знаку Тьмы"],
      purchased: playerData?.upgrades?.includes("Постижение Тьмы") || false,
      type: "beginner_pack",
      upgrade_key: "Постижение Тьмы",
      sign_key: "sign_dark",
      category: "beginner"
    },
    {
      id: 21,
      name: "📚 Конспекты тренера",
      description: "Доступ к развитию персонажа из любой локации",
      price: 500,
      currency: "💎",
      features: ["Доступ к развитию персонажа из любой локации"],
      purchased: playerData?.upgrades?.includes("Конспекты тренера") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 22,
      name: "📚 Лицензия магазина",
      description: "Внимание, персонаж станет магазином, теряя все особенности персонажа",
      price: 3000,
      currency: "💎",
      features: ["Трансформация в магазин - глобальные передачи, отсутствие возможности передвигаться и действовать"],
      purchased: playerData?.upgrades?.includes("Лицензия магазина") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 23,
      name: "🗝️ Переносчик обителей",
      description: "Позволяет открыть путь до такого же этажа, как и в максимально прокаченной Обители.",
      price: 5000,
      currency: "💎",
      features: [
        "Компонент ритуала открытия проходов",
        "Ритуал расходует 2 единицы чешуи за каждые начатые 100 открываемых этажей",
        "За один ритуал открывается любое число недостающих этажей"
      ],
      purchased: false,
      type: "consumable",
      maxQuantity: 100,
      category: "premium"
    },
    {
      id: 26,
      name: "📜 Торговый приказчик",
      description: "Приказчик принимает товары по вашему прайс-листу и рассчитывается с продавцами из вашего кошеля.",
      price: 500,
      currency: "💎",
      features: ["Постоянный доступ к личному прайс-листу", "Автоматическая оплата при передаче вам предметов", "Настройка цен через приложение и бота"],
      purchased: playerData?.upgrades?.includes("Торговый приказчик") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 25,
      name: "🕵️ Тайный осведомитель",
      description: "Узнавайте о контракте на вашу голову и откупайтесь дистанционно.",
      price: 250,
      currency: "💎",
      features: ["Постоянные уведомления о новых контрактах в боте", "Откуп в приложении или командой боту", "Откуп за оставшуюся награду в золоте, вне боя"],
      purchased: playerData?.upgrades?.includes("Тайный осведомитель") || false,
      type: "permanent",
      category: "premium"
    },
    {
      id: 24,
      name: "⚒️ Переносная кузня",
      description: "Создавайте предметы и расходники из инвентаря в любой локации вне боя.",
      price: 500,
      currency: "💎",
      features: ["Постоянный доступ к вкладке Кузня", "Стрелы, болты и пустые свитки", "Выход расходников растёт от Кузнеца"],
      purchased: playerData?.upgrades?.includes("Переносная кузня") || false,
      type: "permanent",
      category: "premium"
    },
  ];

  // Фильтруем товары по активной вкладке и скрываем уже купленные новичковые
  const visibleProducts = donationProducts.filter(product => {
    if (activeTab === "premium") return product.category === "premium";
    // Для вкладки beginner показываем только товары категории beginner, которые не куплены
    if (activeTab === "beginner") {
      if (product.category !== "beginner") return false;
      // Если товар уже куплен (проверяем по upgrade_key), не показываем
      if (product.upgrade_key && playerData?.upgrades?.includes(product.upgrade_key)) return false;
      return true;
    }
    return false;
  });

  const filteredProducts = browseLocalItems(visibleProducts, browse);

  const selectedTransferOption = transferOptions?.options?.find(
    option => option.dungeon_key === selectedAbode
  );

  const handlePurchaseClick = (product) => {
    if (purchaseInFlight.current) return;
    setSelectedProduct(product);
    setQuantity(1);
    setCustomRequest("");
    setNewName("");
    setSelectedWeapon("");
    setShowConfirmModal(true);
    setError("");
  };

  const handleConfirmPurchase = async () => {
    if (!selectedProduct || purchaseInFlight.current) return;
    const product = selectedProduct;
    if (product.type === 'rename' && (!newName || newName.length > 29 || newName === playerData?.name)) {
      setError('Введите новое имя длиной от 1 до 29 символов, отличающееся от текущего'); return;
    }
    if (product.requiresSelection && customRequest.trim().length < (product.selectionMinLength || 10)) {
      setError(`Пожалуйста, введите описание (минимум ${product.selectionMinLength || 10} символов)`); return;
    }
    if (product.id === 10 && !weaponOptions.includes(selectedWeapon)) {
      setError('Пожалуйста, выберите оружие из списка'); return;
    }
    const extra = product.type === 'rename' ? {new_name: newName}
      : product.requiresSelection ? {custom_request: customRequest.trim()}
      : product.id === 10 ? {custom_request: selectedWeapon} : {};
    const count = product.type === 'consumable' ? quantity : 1;
    const duration = product.type === 'premium' ? product.duration_days : null;
    const session = readSession(), revision = lifecycle.current;
    const current = () => alive.current && revision === lifecycle.current && isSessionCurrent(session);
    purchaseInFlight.current = true; // React state alone cannot exclude two confirmations in one tick.
    setPurchasing(true); setError('');
    let order;
    try {
      order = purchaseOrder(ownerId, product.id, duration, count, extra);
      const result = await premiumPurchase(product.id, duration, count, extra, {requestId: order.requestId, order});
      // The persisted order outlives this screen. Only UI/store updates depend on current().
      if (result.status === 200) completePurchaseOrder(order);
      if (!current()) return;
      if (result.status !== 200) {
        setError(result.detail || result.message || 'Ошибка при покупке'); return;
      }
      const message = product.type === 'rename' ? result.message || `Ваш новый ник: ${result.data?.name || newName}`
        : product.type === 'consumable' ? `Покупка "${product.name}" x${count} успешна!`
        : product.requiresSelection ? `Заказ "${product.name}" отправлен! Администратор свяжется с вами.`
        : product.id === 10 ? `Набор новичка успешно приобретён! Оружие "${selectedWeapon}" выдано.`
        : `Покупка "${product.name}" успешна!`;
      setSuccess(message); setShowConfirmModal(false); setSelectedProduct(null);
      setCustomRequest(''); setSelectedWeapon(''); setNewName('');
      if (user.updatePlayerData) user.updatePlayerData();
      await fetchPlayer();
    } catch (err) {
      if (order && err.definitive) completePurchaseOrder(order);
      if (!current()) return;
      setError(err.message || 'Ошибка при выполнении покупки');
    } finally {
      if (current()) {purchaseInFlight.current = false; setPurchasing(false);}
    }
  };

  const formatPrice = (price, currency) => {
    return `${price.toLocaleString('ru-RU')} ${currency}`;
  };

  const handleQuantityChange = (value) => {
    if (purchaseInFlight.current) return;
    const numValue = parseInt(value);
    if (numValue > 0 && numValue <= (selectedProduct?.maxQuantity || 100)) {
      setQuantity(numValue);
    }
  };

  const calculateTotalPrice = () => {
    if (!selectedProduct) return 0;
    return selectedProduct.price * quantity;
  };

  const isPremiumActive = playerData?.premium_active || false;

  const handleTopUp = async () => {
    setProcessingTopUp(true);
    setError("");
  
    try {
      const returnUrl = window.location.origin + window.location.pathname;
      const email = user.email || '';
      const phone = user.phone || '';
  
      const orderData = await createPaymentOrder(topUpAmount, returnUrl, email, phone);
  
      sessionStorage.setItem('pendingPaymentId', orderData.order_id);
  
      window.location.href = orderData.payment_url;
    } catch (err) {
      console.error('Ошибка создания платежа:', err);
      setError(err.response?.data?.detail || 'Не удалось создать платёж');
      setProcessingTopUp(false);
      setShowTopUpModal(false);
    }
  };

  const handleAbodeTransfer = async () => {
    if (!selectedAbode) {
      setError("Выберите Обитель для открытия проходов");
      return;
    }

    setRitualLoading(true);
    setError("");
    try {
      const result = await performAbodeTransfer(selectedAbode);
      setSuccess(result.message || "Ритуал успешно проведён");
      await Promise.all([fetchPlayer(), fetchTransferOptions()]);
    } catch (err) {
      setError(err.message || "Не удалось провести ритуал");
    } finally {
      setRitualLoading(false);
    }
  };

  if (!delay) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-50">
        <div className="text-center">
          <Spinner animation="border" variant="secondary" role="status" style={{ width: '3rem', height: '3rem' }}>
            <span className="visually-hidden">Loading...</span>
          </Spinner>
          <p className="fantasy-text-gold">Загрузка данных персонажа...</p>
        </div>
      </div>
    );
  }

  if (loading || checkingPayment) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-50">
        <div className="text-center">
          <Spinner animation="border" variant="secondary" />
          <p className="mt-2 text-muted">
            {checkingPayment ? 'Проверка платежа...' : 'Загрузка...'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fantasy-paper content-overlay">
      {playerData?.upgrades?.includes("Тайный осведомитель") && <HeadContractPanel />}
      {/* Уведомления */}
      {success && (
        <Alert variant="success" className="fantasy-alert">
          <div className="text-center">
            <h5>🎉 {success}</h5>
          </div>
        </Alert>
      )}

      {error && (
        <Alert variant="danger" className="fantasy-alert">
          <div className="text-center">
            <h5>❌ Ошибка</h5>
            <p className="mb-0">{error}</p>
          </div>
        </Alert>
      )}

      {/* Заголовок */}
      <div className="text-center mb-5">
        <h2 className="fantasy-text-dark">🌟 Премиум Магазин</h2>
        <p className="fantasy-text-muted">
          Улучшите игровой опыт используя дополнительные функции
        </p>
      </div>

      {/* Баланс далеонов и кнопка пополнения */}
      <Card className="fantasy-card mb-4">
        <Card.Body className="text-center">
          <h5 className="fantasy-text-primary">Ваш баланс</h5>
          <div className="fantasy-text-dark fs-3 fw-bold">
            {(playerData?.daleons || 0).toLocaleString('ru-RU')} 💎
          </div>
          <div className="d-flex flex-column align-items-center mt-3">
            {isPremiumActive && (
              <Badge bg="success" className="mb-2">
                ⭐ Пожинатель активен
              </Badge>
            )}
            <Button
              className="fantasy-btn fantasy-btn-gold"
              onClick={() => setShowTopUpModal(true)}
              disabled={processingTopUp}
            >
              {processingTopUp ? <Spinner size="sm" /> : '💰 Пополнить баланс'}
            </Button>
          </div>
        </Card.Body>
      </Card>

      {/* Вкладки */}
      <Tabs
        activeKey={activeTab}
        onSelect={key => {setActiveTab(key); setBrowse(emptyBrowse());}}
        className="mb-4 fantasy-tabs"
        id="donation-tabs"
      >
        <Tab eventKey="premium" title="Премиум товары" />
        <Tab eventKey="beginner" title="Для новичков" />
      </Tabs>

      <ItemFilters key={activeTab} label="Фильтры премиум-магазина" fields={productFields} categories={[]}
        options={itemFilterOptions(visibleProducts)} sorts={productSorts} onApply={setBrowse}
        result={`Найдено: ${filteredProducts.length} из ${visibleProducts.length}`} />
      {filteredProducts.length === 0 && <p>Товары не найдены.</p>}

      <Row>
        {filteredProducts.map((product) => {
          // Для постоянных улучшений проверяем, куплено ли (только для премиум товаров)
          const isPurchased = product.type === "permanent" ? product.purchased : false;
          const isDisabled = isPurchased || (playerData?.daleons || 0) < product.price;
          
          return (
            <Col key={product.id} lg={6} className="mb-4">
              <Card className={`fantasy-card h-100`}>
                <Card.Body className="d-flex flex-column">
                  <div className="text-center mb-3">
                    <h4 className="fantasy-text-primary">{product.name}</h4>
                    {product.type === "permanent" && product.purchased && (
                      <Badge bg="success" className="mb-2">
                        ✅ Приобретено
                      </Badge>
                    )}
                    {product.type === "premium" && isPremiumActive && (
                      <Badge bg="info" className="mb-2">
                        ⭐ Активен
                      </Badge>
                    )}
                    {product.requiresSelection && (
                      <Badge bg="warning" className="mb-2">
                        ✨ На заказ
                      </Badge>
                    )}
                    {product.id === 10 && (
                      <Badge bg="info" className="mb-2">
                        🎁 Только для новичков
                      </Badge>
                    )}
                    {product.category === "beginner" && product.id !== 10 && (
                      <Badge bg="secondary" className="mb-2">
                        📜 Знак
                      </Badge>
                    )}
                  </div>

                  <Card.Text className="fantasy-text-dark flex-grow-1">
                    {product.description}
                  </Card.Text>

                  <ul className="fantasy-feature-list">
                    {product.features.map((feature, index) => (
                      <li key={index} className="fantasy-text-muted">
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto">
                    <div className="text-center mb-3">
                      <span className="fantasy-text-dark fs-3 fw-bold">
                        {formatPrice(product.price, product.currency)}
                      </span>
                      {product.type === "consumable" && (
                        <div className="mt-1">
                          <small className="fantasy-text-muted">
                            Можно купить оптом (до {product.maxQuantity || 100} шт)
                          </small>
                        </div>
                      )}
                    </div>
                    
                    <Button
                      className={`fantasy-btn w-100 ${
                        isDisabled 
                          ? 'fantasy-btn-secondary fantasy-btn-disabled' 
                          : 'fantasy-btn-gold'
                      }`}
                      onClick={() => !isDisabled && handlePurchaseClick(product)}
                      disabled={purchasing || isDisabled}
                    >
                      {product.type === "permanent" && product.purchased 
                        ? 'Приобретено' 
                        : (playerData?.daleons || 0) < product.price 
                          ? 'Недостаточно средств'
                          : product.requiresSelection
                            ? 'Оформить заказ'
                            : product.type === "consumable"
                              ? 'Купить'
                              : 'Приобрести'
                      }
                    </Button>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          );
        })}
      </Row>

      <Card className="fantasy-card mb-4">
        <Card.Body>
          <h4 className="fantasy-text-primary">🜂 Ритуал открытия проходов</h4>
          <p className="fantasy-text-dark">
            Выбранная Обитель сразу откроется до максимального этажа среди ваших Обителей.
            Текущий этаж и местоположение персонажа не изменятся.
          </p>
          <Alert variant="info">
            Стоимость ритуала: <strong>1 Переносчик обителей</strong>
            {selectedTransferOption ? (
              <>
                {' '}и <strong>{selectedTransferOption.scale_required} ед. «{selectedTransferOption.scale_name}»</strong>.
                {' '}У вас: <strong>{selectedTransferOption.scale_count}</strong> чешуи и{' '}
                <strong>{transferOptions?.transporter_count || 0}</strong> переносчиков.
              </>
            ) : (
              <>. Выберите Обитель, чтобы увидеть фактическое число требуемой чешуи.</>
            )}
          </Alert>
          <Form.Group className="mb-3">
            <Form.Label>Обитель</Form.Label>
            <Form.Select
              value={selectedAbode}
              onChange={(event) => setSelectedAbode(event.target.value)}
              disabled={ritualLoading || !transferOptions}
            >
              <option value="">Выберите Обитель</option>
              {(transferOptions?.options || []).map(option => (
                <option key={option.dungeon_key} value={option.dungeon_key}>
                  {option.name}: {option.current_floor} → {option.target_floor} этаж; нужно {option.scale_required} ед. {option.scale_name} (есть {option.scale_count})
                </option>
              ))}
            </Form.Select>
          </Form.Group>
          {selectedTransferOption && (() => {
            const option = selectedTransferOption;
            return (
              <div>
                <p className="fantasy-text-muted mb-2">
                  Будет открыто этажей: <strong>{option.floors_opened}</strong>. Требуется: {option.scale_name} — {option.scale_required} ед.
                </p>
                <Button
                  className="fantasy-btn fantasy-btn-gold"
                  disabled={!option.can_transfer || ritualLoading}
                  onClick={handleAbodeTransfer}
                >
                  {ritualLoading ? <Spinner size="sm" /> : option.floors_opened === 0 ? 'Уже достигнут максимум' : 'Провести ритуал'}
                </Button>
                {!option.can_transfer && option.floors_opened > 0 && (
                  <small className="d-block text-danger mt-2">Недостаточно компонентов ритуала.</small>
                )}
              </div>
            );
          })()}
        </Card.Body>
      </Card>

      {/* Модальное окно подтверждения покупки */}
      <Modal 
        show={showConfirmModal} 
        onHide={() => {
          if (purchaseInFlight.current) return;
          setShowConfirmModal(false);
          setSelectedProduct(null);
          setCustomRequest("");
          setSelectedWeapon("");
        }}
        centered
        className="fantasy-modal"
        size={selectedProduct?.requiresSelection || selectedProduct?.id === 10 ? "lg" : "md"}
      >
        <Modal.Header closeButton={!purchasing} className="fantasy-card-header fantasy-card-header-primary">
          <Modal.Title className="fantasy-text-gold">
            {selectedProduct?.requiresSelection ? 'Оформление заказа' : 'Подтверждение покупки'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="fantasy-modal-body">
          {selectedProduct && (
            <div className="text-center">
              <h4 className="fantasy-text-primary mb-3">{selectedProduct.name}</h4>
              <p className="fantasy-text-dark">{selectedProduct.description}</p>
              {error && selectedProduct.type !== 'rename' && <Alert variant="danger" role="alert">{error}</Alert>}
              {selectedProduct.type === "rename" && (
                <Form.Group controlId="rename-character-name" className="my-4 text-start">
                  <Form.Label className="fantasy-text-dark">Новый ник персонажа</Form.Label>
                  <p className="fantasy-text-muted">Текущий ник: {playerData?.name}</p>
                  <Form.Control
                    type="text"
                    value={newName}
                    onChange={(event) => { setNewName(event.target.value); setError(""); }}
                    maxLength={29}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={purchasing}
                    placeholder="Введите новое имя"
                  />
                  <Form.Text className="fantasy-text-muted">
                    От 1 до 29 символов: латиница, кириллица, цифры, пробел, точка, апостроф и нижнее подчёркивание.
                    Не более трёх знаков . ' _. Пробелы и специальные знаки нельзя ставить рядом, в начале или в конце.
                    Имя должно быть свободным, без запрещённых слов и игровых команд.
                  </Form.Text>
                  {error && <Alert variant="danger" className="mt-3" role="alert">{error}</Alert>}
                </Form.Group>
              )}
              
              {/* Поле ввода описания для кастомных товаров (арт/анимация) */}
              {selectedProduct.requiresSelection && (
                <div className="my-4">
                  <Form.Group>
                    <Form.Label className="fantasy-text-dark">
                      <strong>Опишите ваш заказ:</strong>
                    </Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={5}
                      disabled={purchasing}
                      value={customRequest}
                      onChange={(e) => setCustomRequest(e.target.value)}
                      placeholder={selectedProduct.selectionPlaceholder || "Введите описание..."}
                      className="fantasy-textarea"
                    />
                    <Form.Text className="fantasy-text-muted">
                      Минимум {selectedProduct.selectionMinLength || 10} символов. 
                      Чем подробнее описание, тем лучше художник поймёт вашу идею.
                    </Form.Text>
                  </Form.Group>
                  {customRequest && customRequest.length < (selectedProduct.selectionMinLength || 10) && (
                    <Alert variant="warning" className="mt-2 fantasy-alert">
                      <small>
                        Осталось { (selectedProduct.selectionMinLength || 10) - customRequest.length } символов
                      </small>
                    </Alert>
                  )}
                </div>
              )}
              
              {/* Выбор оружия для набора новичка */}
              {selectedProduct.id === 10 && (
                <div className="my-4">
                  <Form.Group>
                    <Form.Label className="fantasy-text-dark">
                      <strong>Выберите оружие +2:</strong>
                    </Form.Label>
                    <Form.Select
                      value={selectedWeapon}
                      disabled={purchasing}
                      onChange={(e) => setSelectedWeapon(e.target.value)}
                      className="fantasy-select"
                    >
                      <option value="">-- Выберите оружие --</option>
                      {weaponOptions.map(weapon => (
                        <option key={weapon} value={weapon}>{weapon}</option>
                      ))}
                    </Form.Select>
                    <Form.Text className="fantasy-text-muted">
                      Оружие будет выдано с уровнем +2. Выбранное оружие повлияет на ваш стиль боя.
                    </Form.Text>
                  </Form.Group>
                  <Alert variant="warning" className="mt-3 fantasy-alert">
                    <strong>⚠️ Внимание!</strong> При покупке набора ваш текущий мул будет заменён на осла (грузоподъёмность 175 вместо 150).
                  </Alert>
                </div>
              )}

              {/* Предупреждение для свитков (постижений) */}
              {selectedProduct.category === "beginner" && selectedProduct.id !== 10 && (
                <Alert variant="warning" className="my-4 fantasy-alert">
                  <strong>⚠️ Внимание!</strong> Магия подходит не всем классам. Убедитесь, что ваш класс может изучать эту стихию. Приобретение знака даст +10 к соответствующему навыку.
                </Alert>
              )}
              
              {/* Выбор количества для consumable (не для кастомных и не для новичковых) */}
              {selectedProduct.type === "consumable" && !selectedProduct.requiresSelection && selectedProduct.id !== 10 && (
                <div className="my-4">
                  <Form.Label className="fantasy-text-dark">Количество:</Form.Label>
                  <div className="d-flex align-items-center justify-content-center">
                    <Button 
                      variant="outline-secondary" 
                      onClick={() => handleQuantityChange(Math.max(1, quantity - 1))}
                      disabled={purchasing || quantity <= 1}
                      className="fantasy-btn-outline"
                    >
                      -
                    </Button>
                    <Form.Control
                      type="number"
                      disabled={purchasing}
                      value={quantity}
                      onChange={(e) => handleQuantityChange(e.target.value)}
                      min="1"
                      max={selectedProduct.maxQuantity || 100}
                      className="mx-2 text-center"
                      style={{ width: '100px' }}
                    />
                    <Button 
                      variant="outline-secondary" 
                      onClick={() => handleQuantityChange(Math.min(selectedProduct.maxQuantity || 100, quantity + 1))}
                      disabled={purchasing || quantity >= (selectedProduct.maxQuantity || 100)}
                      className="fantasy-btn-outline"
                    >
                      +
                    </Button>
                  </div>
                  <div className="mt-2">
                    <small className="fantasy-text-muted">
                      Максимальное количество: {selectedProduct.maxQuantity || 100}
                    </small>
                  </div>
                </div>
              )}
              
              <div className="fantasy-price-display mb-3">
                <span className="fantasy-text-gold fs-2 fw-bold">
                  {selectedProduct.type === "consumable" && !selectedProduct.requiresSelection && selectedProduct.id !== 10
                    ? `${formatPrice(calculateTotalPrice(), selectedProduct.currency)} (${quantity} шт.)`
                    : formatPrice(selectedProduct.price, selectedProduct.currency)
                  }
                </span>
                {selectedProduct.type === "consumable" && !selectedProduct.requiresSelection && selectedProduct.id !== 10 && (
                  <div className="mt-1">
                    <small className="fantasy-text-muted">
                      {selectedProduct.price} 💎 за штуку
                    </small>
                  </div>
                )}
              </div>
              
              <Alert variant="info" className="fantasy-alert">
                <small>
                  {selectedProduct.requiresSelection
                    ? 'После подтверждения заявка будет отправлена администратору. С вашего счета будет списана указанная сумма.'
                    : selectedProduct.id === 10
                      ? `С вашего счета будет списано ${selectedProduct.price} далеонов. Вы получите выбранное оружие, комплект брони +2, улучшенного осла и 50 золота.`
                      : `С вашего счета будет списано ${
                          selectedProduct.type === "consumable" && !selectedProduct.requiresSelection
                            ? calculateTotalPrice()
                            : selectedProduct.price
                        } далеонов`
                  }
                </small>
              </Alert>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer className="fantasy-modal-footer">
          <Button 
            className="fantasy-btn fantasy-btn-secondary"
            onClick={() => {
              if (purchaseInFlight.current) return;
              setShowConfirmModal(false);
              setSelectedProduct(null);
              setCustomRequest("");
              setSelectedWeapon("");
            }}
            disabled={purchasing}
          >
            Отмена
          </Button>
          <Button 
            className="fantasy-btn fantasy-btn-gold"
            onClick={handleConfirmPurchase}
            disabled={
              purchasing || (selectedProduct?.type === "rename"
                ? !newName || newName.length > 29 || newName === playerData?.name || (playerData?.daleons || 0) < 200
                : selectedProduct?.type === "consumable" && !selectedProduct.requiresSelection && selectedProduct.id !== 10
                ? (playerData?.daleons || 0) < calculateTotalPrice()
                : selectedProduct?.requiresSelection
                ? !customRequest || customRequest.length < (selectedProduct.selectionMinLength || 10)
                : selectedProduct?.id === 10
                ? !selectedWeapon || (playerData?.daleons || 0) < selectedProduct.price
                : (playerData?.daleons || 0) < (selectedProduct?.price || 0))
            }
          >
            {purchasing ? 'Покупаем…' : selectedProduct?.type === "rename"
              ? 'Сменить ник за 200 💎'
              : selectedProduct?.requiresSelection
              ? 'Отправить заявку'
              : selectedProduct?.type === "consumable"
                ? `Купить ${quantity} шт.`
                : selectedProduct?.id === 10
                  ? 'Приобрести набор'
                  : 'Подтвердить покупку'
            }
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Модальное окно пополнения баланса */}
      <Modal 
        show={showTopUpModal} 
        onHide={() => setShowTopUpModal(false)}
        centered
        className="fantasy-modal"
      >
        <Modal.Header closeButton className="fantasy-card-header fantasy-card-header-primary">
          <Modal.Title className="fantasy-text-gold">Пополнение баланса</Modal.Title>
        </Modal.Header>
        <Modal.Body className="fantasy-modal-body">
          <Form.Group>
            <Form.Label className="fantasy-text-dark">Сумма пополнения (в далеонах)</Form.Label>
            <Form.Control
              type="number"
              value={topUpAmount}
              onChange={(e) => setTopUpAmount(parseInt(e.target.value) || 0)}
              min={10}
              step={10}
              className="text-center"
            />
            <Form.Text className="fantasy-text-muted">
              1 💎 = 1 рубль
            </Form.Text>
          </Form.Group>
          <Alert variant="info" className="mt-3 fantasy-alert">
            <small>
              Вы будете перенаправлены на защищённую страницу оплаты банковской картой.
              После успешной оплаты баланс обновится автоматически.
            </small>
          </Alert>
        </Modal.Body>
        <Modal.Footer className="fantasy-modal-footer">
          <Button 
            className="fantasy-btn fantasy-btn-secondary"
            onClick={() => setShowTopUpModal(false)}
            disabled={processingTopUp}
          >
            Отмена
          </Button>
          <Button 
            className="fantasy-btn fantasy-btn-gold"
            onClick={handleTopUp}
            disabled={processingTopUp || topUpAmount < 10}
          >
            {processingTopUp ? <Spinner size="sm" /> : 'Перейти к оплате'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
});

export default DonationTab;
