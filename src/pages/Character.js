import {effectRows} from '../utils/effectPresentation';
import {formatExperienceProgress} from '../utils/experienceDisplay';
import SpellBook from '../components/SpellBook';
import AbilityOrder from '../components/AbilityOrder';
import {Link, useLocation, useNavigate} from 'react-router-dom';
import {isPlayerEventsEnabled} from '../utils/playerEvents';
import {helpHref} from '../utils/gameHelp';
import { useState, useContext, useEffect, useMemo } from "react";
import { Container, Spinner, Tabs, Tab, Card, Row, Col, Badge, OverlayTrigger, Tooltip } from "react-bootstrap";
import { Context } from "../index";
import { observer } from "mobx-react-lite";
import { dict_translator } from "../utils/Helpers";
import {
  attributesDescDict,
  skillsDescDict,
  talentsDescDict,
  abilitiesDescDict,
  keyMappingDict,
} from "../utils/descriptions";
import UpgradeTab from "../components/UpgradeTab";
import {abilityDescription, abilityRows, abilityTitle, visibleAbilities} from '../utils/abilityPresentation';
import {talentDefinition, talentEffectText, talentEntries, talentRequirements} from '../utils/talentPresentation';
import {spellRows, spellDescription} from '../utils/spellPresentation';
import api from '../http/apiClient';
import ParameterDetails from "../components/ParameterDetails";
import CharacterQuestJournal from "../components/CharacterQuestJournal";
import GetDataById from "../http/GetData";
import { CHARACTER_QUESTS_HASH } from "../utils/constants";
import "./CharacterReadability.css";

const sectionHashes = {
  Параметры: '', Атрибуты: '#attributes', Навыки: '#skills', Магия: '#magic',
  Таланты: '#talents', Умения: '#abilities', Эффекты: '#effects',
  Прокачка: '#upgrade', Квесты: CHARACTER_QUESTS_HASH,
};

// Хук для загрузки данных персонажа
const usePlayerData = (userId) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    console.log("[usePlayerData] userId changed:", userId);
    if (userId === undefined || userId === null) {
      console.log("[usePlayerData] userId is undefined or null, setting loading false");
      setLoading(false);
      return;
    }

    let cancelled = false;
    const fetchData = async () => {
      console.log("[usePlayerData] starting fetch for userId:", userId);
      try {
        setLoading(true);
        setError(null);
        const response = await GetDataById(userId);
        console.log("[usePlayerData] fetch response:", response);
        if (!cancelled) {
          if (response?.data) {
            console.log("[usePlayerData] data received, setting data");
            setData(response.data);
          } else {
            console.warn("[usePlayerData] no data in response");
            setData(null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error("[usePlayerData] fetch error:", err);
          setError(err.message || "Failed to load character data");
        }
      } finally {
        if (!cancelled) {
          console.log("[usePlayerData] fetch finished, setting loading false");
          setLoading(false);
        }
      }
    };

    fetchData();
    return () => {
      console.log("[usePlayerData] cleanup, cancelled true");
      cancelled = true;
    };
  }, [userId]);

  return { data, loading, error };
};

const Character = observer(() => {
  const { user } = useContext(Context);
  const { hash } = useLocation();
  const navigate = useNavigate();
  const user_id = user?.user?.id;
  console.log("[Character] user_id:", user_id);

  const { data: initialData, loading: initialLoading, error: initialError } = usePlayerData(user_id);
  console.log("[Character] initialData:", initialData, "initialLoading:", initialLoading, "initialError:", initialError);

  const [playerData, setPlayerData] = useState(null);
  const [showAbilityOrder, setShowAbilityOrder] = useState(false);
  const [signDescriptions, setSignDescriptions] = useState({});
  const experienceMode = user.player_data?.experience_display_mode || playerData?.experience_display_mode || "numbers";
  const experienceText = formatExperienceProgress(playerData?.experience, playerData?.experience_next_level, experienceMode);
  const activeSection = Object.keys(sectionHashes).find(section => sectionHashes[section] === hash) || 'Параметры';
  const selectSection = section => {
    const nextHash = sectionHashes[section];
    if (nextHash !== undefined && hash !== nextHash) navigate({ hash: nextHash }, { replace: true });
  };
  const [delay, setDelay] = useState(false);
  const [useBlueTheme, setUseBlueTheme] = useState(true);
  const [canUpgrade, setCanUpgrade] = useState(false);

  const needsSignDescriptions = Object.values(playerData?.abilities || {}).some(
    ability => ability?.type === 'sign_technique' && !ability.description);
  useEffect(() => {
    if (activeSection !== 'Умения' || !needsSignDescriptions) return;
    const controller = new AbortController();
    api.get('/sign-techniques', { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) {
        setSignDescriptions(Object.fromEntries((data?.techniques || []).flatMap(row =>
          [[row.id, row.description], [row.name, row.description]])));
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [activeSection, needsSignDescriptions, user_id]);


  // Синхронизация загруженных данных с локальным стейтом и store
  useEffect(() => {
    console.log("[Character] sync effect triggered, initialData:", initialData);
    if (initialData) {
      console.log("[Character] setting playerData and updating store");
      setPlayerData(initialData);
      user.setPlayer(initialData);
      setCanUpgrade(hasSpecialItem(initialData));
    } else {
      console.log("[Character] initialData is falsy, not updating");
    }
  }, [initialData, user]);

  // Искусственная задержка для плавности UI
  useEffect(() => {
    console.log("[Character] delay effect triggered, playerData:", playerData);
    if (playerData) {
      const timer = setTimeout(() => {
        console.log("[Character] setting delay to true");
        setDelay(true);
      }, 500);
      return () => clearTimeout(timer);
    } else {
      console.log("[Character] playerData falsy, setting delay false");
      setDelay(false);
    }
  }, [playerData]);

  const hasSpecialItem = (data) => {
    // TODO: реализовать проверку
    return true;
  };

  // ... (все вспомогательные функции остаются без изменений)
  const arrToCountedDict = (arr) => {
    const countedDict = {};
    if (!Array.isArray(arr)) return countedDict;
    for (let i = 0; i < arr.length; i++) {
      countedDict[arr[i]] = (countedDict[arr[i]] || 0) + 1;
    }
    return countedDict;
  };

  const getTranslation = (value) => dict_translator[value] || value;

  const translateArray = (arr) => {
    if (!Array.isArray(arr)) return arr;
    return arr.map((item) => dict_translator[item] || item);
  };

  const prepareDataValues = (value, key = null) => {
    if (value === null || value === undefined) return "";

    if (Array.isArray(value)) {
      if (key === "influencing" || key === "влияющие") {
        return translateArray(value).join(", ");
      }

      let valueString = "";
      const valueDict = arrToCountedDict(value);
      for (const [k, v] of Object.entries(valueDict)) {
        const translatedKey = getTranslation(k);
        valueString += (valueString ? ", " : "") + translatedKey + (v > 1 ? `(${v})` : "");
      }
      return valueString;
    }

    if (value && typeof value === "object") {
      let valueString = "";
      for (const [k, v] of Object.entries(value)) {
        if (valueString) valueString += ", ";
        if (k === "influencing" || k === "влияющие") {
          const translated = Array.isArray(v) ? translateArray(v).join(", ") : v;
          valueString += `${getTranslation(k)}: ${translated}`;
        } else {
          valueString += `${getTranslation(k)}: ${prepareDataValues(v, k)}`;
        }
      }
      return valueString;
    }

    if (typeof value === "number") {
      return Number.isInteger(value) ? value : value.toFixed(1);
    }
    if (typeof value === "string") {
      return getTranslation(value);
    }
    if (typeof value === "boolean") {
      return value ? "Да" : "Нет";
    }
    return value;
  };

  const getModByAtt = (att, agi = false) => {
    let current = 10;
    let step = 1;
    if (agi) step = 2;
    let mod = 0;

    if (att < 10) {
      while (current - step >= att) {
        current -= step;
        step += 1;
        mod--;
      }
      if (current - att !== 0) mod--;
    } else {
      while (current + step <= att) {
        current += step;
        step += 1;
        mod++;
      }
    }
    return mod < 0 ? `${mod}` : `+${mod}`;
  };

  const prepareAttString = (att, att_inc, agi = false) => {
    const total = (att || 0) + (att_inc || 0);
    return `${total} (${getModByAtt(total, agi)}), ${att || 0} + ${att_inc || 0}`;
  };

  const calculateLevelProgress = () => {
    if (!playerData) return 0;
    const current = playerData.experience || 0;
    const next = playerData.experience_next_level || 1;
    return next > 0 ? (current / next) * 100 : 0;
  };

  const calculateHealthProgress = () => {
    if (!playerData) return 0;
    const current = playerData.current_health || 0;
    const max = playerData.max_health || 1;
    return max > 0 ? (current / max) * 100 : 0;
  };

  // Мемоизированные данные секций
  const sectionData = useMemo(() => {
    if (!playerData) return {};

    return {
      Атрибуты: {
        type: "Атрибуты",
        displayType: "keyValue",
        data: {
          "Восприятие 👁": prepareAttString(playerData.perception, playerData.perception_increase),
          "Сила 🏋️": prepareAttString(playerData.strength, playerData.strength_increase),
          "Ловкость 🤸": prepareAttString(playerData.agility, playerData.agility_increase, true),
          "Телосложение 🫀": prepareAttString(playerData.constitution, playerData.constitution_increase),
          "Интеллект 🎓": prepareAttString(playerData.intelligence, playerData.intelligence_increase),
          "Харизма 🤝": prepareAttString(playerData.charisma, playerData.charisma_increase),
          "Мудрость 🧙": prepareAttString(playerData.wisdom, playerData.wisdom_increase),
          "Удача 🍀": prepareAttString(playerData.luck, playerData.luck_increase),
        },
      },
      Навыки: {
        type: "Навыки",
        displayType: "keyValue",
        data: {
          "Торговля 💰": playerData.barter,
          "Устрашение 👺": playerData.intimidation,
          "Воодушевление 🌟": playerData.persuasion,
          "Скрытность 🥷": playerData.sneak,
          "Наблюдательность 👀": playerData.observation,
          "Обнажение сути 🔍": playerData.identification,
          "Знание магии 📖": playerData.knowledge,
          "Ловушки и замки 🗝️": playerData.lockpicking,
          "Знание природы 🌿": playerData.animal_training,
          "Атлетика 🏃": playerData.athletics,
          "Каллиграфия ✍️": playerData.calligraphy,
          "Стойкость 🧱": playerData.fortitude,
          "Медицина 🩺": playerData.medicine,
          "Мечи ⚔️": playerData.swords,
          "Кинжалы 🗡️": playerData.knifes,
          "Топоры 🪓": playerData.axes,
          "Молоты 🔨": playerData.hammers,
          "Луки 🏹": playerData.bows,
          "Посохи 🪄": playerData.staffs,
          "Копья 🔱": playerData.spears,
          "Арбалеты 🎯": playerData.crossbows,
          "Метательное оружие 🔪": playerData.throwing_weapon,
          "Щиты 🛡️": playerData.shield,
        },
      },
      Магия: {
        type: "Магия",
        displayType: "magicCards",
        data: playerData.prepared_magic || {},
      },
      Таланты: {
        type: "Таланты",
        displayType: "talentCards",
        data: talentEntries(playerData.talents, playerData.inactive_talents),
      },
      Умения: {
        type: "Умения",
        displayType: "abilityCards",
        data: visibleAbilities(playerData.abilities),
      },
      Эффекты: {
        type: "Эффекты",
        displayType: "cards",
        data: playerData.temporary_effects || {},
      },
    };
  }, [playerData]);

  // Описания и тултипы
  const getDescription = (category, key) => {
    const mappedKey = keyMappingDict[key];
    const searchKey = mappedKey || key;

    let dict;
    switch (category) {
      case "Атрибуты":
        dict = attributesDescDict;
        break;
      case "Навыки":
        dict = skillsDescDict;
        break;
      case "Таланты":
        dict = talentsDescDict;
        break;
      case "Умения":
        dict = abilitiesDescDict;
        break;
      default:
        dict = {};
    }

    const reverseMapping = {};
    Object.keys(keyMappingDict).forEach((keyWithEmoji) => {
      const cleanKey = keyMappingDict[keyWithEmoji];
      reverseMapping[cleanKey] = keyWithEmoji;
    });

    const possibleKeys = [
      searchKey,
      keyMappingDict[searchKey],
      reverseMapping[searchKey],
      searchKey?.replace(/[^\w\s]/g, "").trim(),
    ].filter(Boolean);

    for (const testKey of possibleKeys) {
      if (dict[testKey]) return dict[testKey];
    }
    return "Описание для этого элемента пока не добавлено";
  };

  const renderTooltip = (description) => (
    <Tooltip className="fantasy-tooltip">{description}</Tooltip>
  );

  // Компоненты карточек
  const AttributeWithTooltip = ({ category, itemKey, value }) => {
    const description = getDescription(category, itemKey);
    return (
      <OverlayTrigger placement="top" delay={{ show: 250, hide: 400 }} overlay={renderTooltip(description)}>
        <div className="fantasy-attribute-item">
          <div className="attribute-content">
            <span className="fantasy-attribute-key">{itemKey}</span>
            <span className="fantasy-attribute-value">{value}</span>
          </div>
        </div>
      </OverlayTrigger>
    );
  };

  const MagicCard = ({ spellKey, spellData }) => {
    const description = spellDescription(spellData, playerData);
    return (
      <Col xs={12} sm={6} md={4} lg={3} className="mb-3">
        <Card className="h-100 fantasy-card">
          <Card.Header className="fantasy-card-header fantasy-card-header-magic">
            <h6 className="mb-0">{spellData?.name || spellKey}</h6>
          </Card.Header>
          <Card.Body>
            {description && <p>{description}</p>}
            {spellRows(spellData, playerData).map(([label, amount]) => (
              <div key={label + amount} className="fantasy-stat-row">
                <span className="fantasy-text-muted">{label}:</span>
                <span className="fantasy-text-bold">{amount}</span>
              </div>
            ))}
          </Card.Body>
        </Card>
      </Col>
    );
  };

  const TalentCard = ({ row }) => {
    const data = talentDefinition(row.name, playerData.talent_details);
    const requirements = talentRequirements(data.requirements);
    return (
      <Col xs={12} sm={6} md={4} lg={3} className="mb-3">
        <Card className="h-100 fantasy-card">
          <Card.Header className="fantasy-card-header fantasy-card-header-warning">
            <h6 className="mb-0">{row.name} <Badge className="ms-2">x{row.active + row.inactive}</Badge></h6>
          </Card.Header>
          <Card.Body>
            <p style={{whiteSpace: 'pre-line'}}>{talentEffectText(data.effects) || 'Описание таланта пока недоступно.'}</p>
            {row.inactive > 0 && <p>Действует: {row.active} · Неактивно: {row.inactive}</p>}
            {requirements && <p className="fantasy-text-muted">Требования: {requirements}</p>}
            {data.take_times != null && <small>Максимум рангов: {data.take_times}</small>}
          </Card.Body>
        </Card>
      </Col>
    );
  };

  const AbilityCard = ({ abilityKey, abilityData }) => {
    const fallback = abilitiesDescDict[abilityKey] || '';
    const signDescription = abilityData?.type === 'sign_technique' &&
      (signDescriptions[abilityData.technique_id] || signDescriptions[abilityKey]);
    const description = abilityKey === 'Удар вампира'
      ? fallback
      : abilityDescription(abilityData, signDescription || fallback);
    return (
      <Col xs={12} sm={6} md={4} lg={3} className="mb-3">
        <Card className="h-100 fantasy-card">
          <Card.Body>
            <details className="ability-details">
              <summary><h6>{abilityTitle(abilityKey, abilityData)}</h6><span>Описание и эффекты</span></summary>
              {description && <p>{description}</p>}
              {abilityRows(abilityData || {}).filter(([key]) => key !== 'Описание').map(([key, value]) => (
                <div key={key + value} className="fantasy-stat-row"><span className="fantasy-text-muted">{key}:</span><span className="fantasy-text-bold">{value}</span></div>
              ))}
            </details>
          </Card.Body>
        </Card>
      </Col>
    );
  };

  const CardItem = ({ title, content, category, count = null }) => {
    const description = getDescription(category, title);
    return (
      <Col xs={12} sm={6} md={4} lg={3} className="mb-3">
        <OverlayTrigger placement="top" delay={{ show: 250, hide: 400 }} overlay={renderTooltip(description)}>
          <Card className="h-100 fantasy-card">
            <Card.Header className={`fantasy-card-header fantasy-card-header-${getCategoryColor(category)}`}>
              <h6 className="mb-0">
                {title}
                {count !== null && <Badge className="ms-2">x{count}</Badge>}
              </h6>
            </Card.Header>
            <Card.Body>
              {typeof content === "object" && content !== null ? (
                (category === 'Эффекты' ? effectRows(content) : Object.entries(content)).map(
                  ([key, value]) =>
                    key !== "name" && (
                      <div key={key} className="fantasy-stat-row">
                        <span className="fantasy-text-muted">{getTranslation(key)}:</span>
                        <span className="fantasy-text-bold text-muted">
                          {Array.isArray(value) && (key === "influencing" || key === "влияющие")
                            ? translateArray(value).join(", ")
                            : prepareDataValues(value, key)}
                        </span>
                      </div>
                    )
                )
              ) : (
                <div className="text-center fantasy-text-muted">{prepareDataValues(content)}</div>
              )}
            </Card.Body>
          </Card>
        </OverlayTrigger>
      </Col>
    );
  };

  const renderSectionData = (category) => {
    const categoryData = sectionData[category];
    if (!categoryData) return null;

    switch (categoryData.displayType) {
      case "keyValue":
        return (
          <div className="fantasy-attributes-grid">
            {Object.entries(categoryData.data).map(([key, value]) => (
              <AttributeWithTooltip key={key} category={category} itemKey={key} value={value} />
            ))}
          </div>
        );
      case "magicCards":
        return (
          <>
          {isPlayerEventsEnabled() && <p><Link className="fantasy-btn" to="/sign-techniques">Приёмы знаков · открываются автоматически</Link></p>}
          <SpellBook spells={categoryData.data}
            onSaved={spells=>{setPlayerData(previous=>({...previous,prepared_magic:spells}));}}
            renderSpell={(key,value)=><MagicCard spellKey={key} spellData={value}/>}/>
          </>
        );
      case "abilityCards":
        return (
          <>
            <div className="spell-book-tools">
              <button type="button" aria-expanded={showAbilityOrder}
                onClick={() => setShowAbilityOrder(value => !value)}>Настроить порядок умений</button>
            </div>
            {showAbilityOrder && <AbilityOrder onPurchased={daleons => setPlayerData(previous => ({
              ...previous, daleons, upgrades: [...new Set([...(previous.upgrades || []), 'Порядок умений'])],
            }))}/>}
            <Row>
              {Object.entries(categoryData.data).map(([key, value]) => (
                <AbilityCard key={key} abilityKey={key} abilityData={value} />
              ))}
            </Row>
          </>
        );
      case "talentCards":
        return <Row>{categoryData.data.map(row => <TalentCard key={row.name} row={row}/>)}</Row>;
      case "cards":
        return (
          <Row>
            {Object.entries(categoryData.data).map(([key, value]) => (
              <CardItem
                key={key}
                title={getTranslation(key)}
                content={value}
                category={category}
                count={category === "Таланты" ? value : null}
              />
            ))}
          </Row>
        );
      default:
        return null;
    }
  };

  const statKeys = {'Очки действия 🏃': 'action_points', 'Инициатива ⏳': 'initiative',
    'Ближняя атака': 'melee_attack', 'Ближний урон': 'melee_damage', 'Дальняя атака': 'range_attack',
    'Дальний урон': 'range_damage', 'Магическая атака': 'magic_attack', 'Магический урон': 'magic_damage',
    'Атака духа': 'pray_attack', 'Урон духа': 'pray_damage', 'Класс защиты': 'current_defence', 'Магическое сопротивление': 'magic_resist'};
  const renderStatCard = (title, icon, data, color = "warning") => title === 'Основная информация' ? null : (
    <Col md={6} lg={4} className="mb-3">
      <details className={`character-stat-section fantasy-card character-stat-section-${color}`}>
        <summary>{icon} {title}</summary>
        <div className="card-body">
          {Object.entries(data).map(([key, value]) => statKeys[key]
            ? <ParameterDetails key={key} player={playerData} parameter={statKeys[key]} label={key} value={value} />
            : <div key={key} className="fantasy-stat-row"><span>{key}:</span><Badge className="fantasy-badge fantasy-badge-muted">{value ?? "—"}</Badge></div>)}
          {title === "Основная информация" && (
            <>
              <div className="progress-section">
                <div className="progress-label">
                  <div className="progress-label-left">
                    <span className="health-icon">❤️</span>
                    <span>Здоровье</span>
                  </div>
                  <div className="progress-label-right">{Math.round(calculateHealthProgress())}%</div>
                </div>
                <div className="health-progress">
                  <div
                    className={`health-fill ${calculateHealthProgress() < 30 ? "low-health" : ""}`}
                    style={{ width: `${calculateHealthProgress()}%` }}
                  />
                  <div className="progress-text">
                    {playerData?.current_health ?? 0} / {playerData?.max_health ?? 1}
                  </div>
                </div>
              </div>
              <div className="progress-section">
                <div className="progress-label">
                  <div className="progress-label-left">
                    <span className={`experience-icon ${useBlueTheme ? "blue" : ""}`}>
                      {useBlueTheme ? "🔷" : "📈"}
                    </span>
                    <span>Опыт</span>
                  </div>
                  {experienceMode !== "percent" && <div className="progress-label-right">{Math.round(calculateLevelProgress())}%</div>}
                </div>
                <div className="experience-progress">
                  <div
                    className={`experience-fill ${useBlueTheme ? "blue-theme" : ""}`}
                    style={{ width: `${calculateLevelProgress()}%` }}
                  />
                  <div className="progress-text">
                    {experienceText}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </details>
    </Col>
  );

  // Определяем, показывать ли спиннер
  const isLoading = initialLoading || !delay || !playerData;
  console.log("[Character] render: isLoading =", isLoading, "initialLoading:", initialLoading, "delay:", delay, "playerData:", playerData);

  if (!initialLoading && !initialData) {
    return <div role="alert" className="fantasy-paper p-3">Не удалось загрузить персонажа. Обновите страницу, чтобы повторить запрос.</div>;
  }

  if (isLoading) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-50">
        <div className="text-center">
          <Spinner animation="border" variant="secondary" role="status" style={{ width: "3rem", height: "3rem" }}>
            <span className="visually-hidden">Loading...</span>
          </Spinner>
          <p className="fantasy-text-gold">Загрузка данных персонажа...</p>
        </div>
      </div>
    );
  }

  if (initialError) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-50">
        <div className="text-center">
          <p className="text-danger">Ошибка загрузки данных: {initialError}</p>
          <button className="btn btn-secondary" onClick={() => window.location.reload()}>
            Повторить
          </button>
        </div>
      </div>
    );
  }

  // Основной рендер
  return (
    <div className="character-container">
      <section className="character-overview fantasy-paper" aria-label="Кратко о персонаже">
        <div className="character-overview-title"><h1>{playerData.name}</h1><span>Уровень {playerData.level}</span></div>
        <p>{playerData.Race} · {playerData.Character_class}</p>
        <div className="character-overview-vitals">
          <span>❤️ {playerData.current_health}/{playerData.max_health}</span><span>🏃 {playerData.current_action_points ?? playerData.action_points}/{playerData.action_points} ОД</span>
        </div>
        <progress max={playerData.max_health || 1} value={playerData.current_health || 0} aria-label="Здоровье" />
        <p>💡 Опыт: {experienceText}</p>
        {Number.isInteger(playerData.fargos_watch_reputation) &&
          <Link className="character-watch" to={helpHref('бестиарий')}>
            📖 Дозор Фаргоса · Репутация {playerData.fargos_watch_reputation}
          </Link>}
        <button type="button" className="fantasy-btn character-upgrade-link" onClick={() => selectSection('Прокачка')}>
          Развитие: {playerData.free_attribute_points || 0} атр. · {playerData.free_skill_points || 0} навыков · {playerData.free_talent_points || 0} талантов
        </button>
        <div className="character-active-effects">
          {Object.keys(playerData.temporary_effects || {}).length > 0 ? <button className="fantasy-btn" onClick={() => selectSection('Эффекты')}>Эффекты: {Object.keys(playerData.temporary_effects).join(', ')}</button> : <span>Временных эффектов нет</span>}
        </div>
        <details><summary>Дополнительные сведения</summary><p>Скидка: {playerData.discount || 0}% · Очки навыков за уровень: {playerData.points_per_level ?? '—'}</p></details>
      </section>
      <label className="character-section-picker">Раздел персонажа
        <select className="form-select" value={activeSection} onChange={event => selectSection(event.target.value)}>
          {Object.keys(sectionHashes).map(section => <option key={section}>{section}</option>)}
        </select>
      </label>
      <Tabs activeKey={activeSection} onSelect={selectSection} transition={false} id="playerInfo" className="fantasy-tabs mb-3" justify>
        <Tab eventKey="Параметры" title="📊 Параметры">
          <Container fluid>
            <Row className="g-3">
              {renderStatCard(
                "Основная информация",
                "👤",
                {
                  Имя: playerData.name,
                  Раса: playerData.Race,
                  Класс: playerData.Character_class,
                  "Очки навыков": playerData.points_per_level,
                  Скидка: `${playerData.discount}%`,
                  Уровень: playerData.level || 1,
                },
                "primary"
              )}

              {renderStatCard(
                "Особенности",
                "⚡",
                {
                  Кровожадность: playerData.bloodlust || 0,
                  Ярость: playerData.rage || 0,
                  Регенерация: playerData.regeneration || 0,
                  Воскрешение: playerData.ressurect || 0,
                  "Доп. очки передвижения": playerData.move_OP,
                  "Зелья за бой": playerData.consumable_items,
                  "Модификатор скрытности": playerData.sneak_check,
                  "Очки действия 🏃": playerData.action_points,
                  "Инициатива ⏳": playerData.initiative,
                },
                "success"
              )}

              {renderStatCard(
                "Атака",
                "🗡️",
                {
                  "Ближняя атака": playerData.melee_attack,
                  "Ближний урон": playerData.melee_damage,
                  "Дальняя атака": playerData.range_attack,
                  "Дальний урон": playerData.range_damage,
                  "Магическая атака": playerData.magic_attack || 0,
                  "Магический урон": playerData.magic_damage || 0,
                  "Атака духа": playerData.pray_attack || 0,
                  "Урон духа": playerData.pray_damage || 0,
                  "Шанс критического удара": `${playerData.crit_chance}%`,
                },
                "warning"
              )}

              {renderStatCard(
                "Физическая защита",
                "🛡️",
                {
                  "Класс защиты": playerData.current_defence,
                  [dict_translator.piercing_deduction]: playerData.piercing_deduction,
                  [dict_translator.bludge_deduction]: playerData.bludge_deduction,
                  [dict_translator.slashing_deduction]: playerData.slashing_deduction,
                },
                "info"
              )}

              {renderStatCard(
                "Магическая защита",
                "🪄",
                {
                  "Магическое сопротивление": playerData.magic_resist,
                  [dict_translator.fire_deduction]: playerData.fire_deduction,
                  [dict_translator.ice_deduction]: playerData.ice_deduction,
                  [dict_translator.electric_deduction]: playerData.electric_deduction,
                  ...(playerData.lightning_resistance > 0 && {
                    [dict_translator.lightning_resistance]: `+${playerData.lightning_resistance}`,
                  }),
                  [dict_translator.dark_deduction]: playerData.dark_deduction,
                  [dict_translator.light_deduction]: playerData.light_deduction,
                  [dict_translator.life_deduction]: playerData.life_deduction,
                  [dict_translator.sound_deduction]: playerData.sound_deduction,
                  [dict_translator.wind_deduction]: playerData.wind_deduction,
                  [dict_translator.death_deduction]: playerData.death_deduction,
                },
                "magic"
              )}
            </Row>
          </Container>
        </Tab>

        {["Атрибуты", "Навыки", "Магия", "Таланты", "Умения", "Эффекты"].map((category) => (
          <Tab key={category} eventKey={category} title={getTabTitle(category)}>
            <Container fluid>
              <Row>
                <Col>
                  <Card className="fantasy-card">
                    <Card.Header className="fantasy-card-header">
                      <h5 className="fantasy-text-gold">{category}</h5>
                    </Card.Header>
                    <Card.Body>{renderSectionData(category)}</Card.Body>
                  </Card>
                </Col>
              </Row>
            </Container>
          </Tab>
        ))}

        <Tab eventKey="Прокачка" title="📈 Прокачка">
          <UpgradeTab playerData={playerData} setPlayerData={setPlayerData} canUpgrade={canUpgrade} />
        </Tab>
        <Tab eventKey="Квесты" title="📜 Квесты">
          {activeSection === 'Квесты' && <CharacterQuestJournal key={user_id} />}
        </Tab>
      </Tabs>
    </div>
  );
});

const getTabTitle = (category) => {
  const icons = {
    Параметры: "📊",
    Атрибуты: "⭐",
    Навыки: "🎯",
    Магия: "🔮",
    Таланты: "💫",
    Умения: "⚡",
    Эффекты: "🕒",
    Прокачка: "📈",
  };
  return `${icons[category]} ${category}`;
};

const getCategoryColor = (category) => {
  const colors = {
    Параметры: "primary",
    Атрибуты: "primary",
    Навыки: "success",
    Магия: "magic",
    Таланты: "warning",
    Умения: "info",
    Эффекты: "secondary",
  };
  return colors[category] || "primary";
};

export default Character;
