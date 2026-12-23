import { abilityRows, formatAbilityValue } from './abilityPresentation';
import { spellElement } from './spellBook';

const kinds = {
  normal: 'Обычное заклинание',
  palms: 'Подготовленная длань',
  clots: 'Растущий сгусток',
  short_dash: 'Короткий рывок',
  sphere: 'Защитная сфера',
  maintained: 'Поддерживаемое усиление',
  flow: 'Усиленный поток',
};
const elements = {fire:'Огонь',ice:'Лёд',electric:'Молния',wind:'Ветер',
  stone:'Камень',power:'Власть',sound:'Звук',life:'Жизнь',light:'Свет',dark:'Тьма',death:'Смерть'};
const forms = {sign_touch:'Длань',sign_distant:'Сгусток',sign_dash:'Рывок',
  sign_ray:'Поток',sign_weapon_enchant:'Усиление оружия',sign_armor_enchant:'Сфера'};

function variant(spell) {
  const key = spell._spell_variant;
  return Object.prototype.hasOwnProperty.call(kinds, key) ? key : 'normal';
}
function tier(player, form) {
  const level = Number(player?.[form] || 0);
  return level >= 500 ? 2 : level >= 250 ? 1 : level >= 100 ? 0 : null;
}

export function spellDescription(spell = {}, player = {}) {
  if (!spell || typeof spell !== 'object' || Array.isArray(spell)) return 'Данные заклинания недоступны.';
  const kind = variant(spell);
  const mastery = tier(player, spell.associated_skills?.[1]);
  const augmentation = Boolean(spell._augmentation || spell.improve?.includes('sign_magic_augmentation'));
  switch (kind) {
    case 'palms':
      return 'Срабатывает при сближении врага в течение трёх личных ходов. Усиление ' +
        (mastery === null ? '15/25/35% в зависимости от навыка формы.' : [15,25,35][mastery] + '%.');
    case 'clots':
      return 'Урон заготовки растёт до выпуска: ' + (mastery === null ?
        '15/20/25% за ход, до 45/60/75%.' : [15,20,25][mastery] + '% за ход, до ' + [45,60,75][mastery] + '%.');
    case 'short_dash':
      return 'Наносит 50% расчётного урона и игнорирует вихри.';
    case 'sphere':
      return 'В конце хода мага даёт щит вместо урона. Общий щит ограничен максимальным здоровьем получателя.' +
        (augmentation ? ' Можно наложить на союзника в пределах 4 клеток.' : '');
    case 'maintained':
      return 'Магический компонент усиления оружия увеличен на 50%. Каждое оружие поддерживается отдельно.' +
        (augmentation ? ' Можно усилить оружие союзника в пределах 4 клеток.' : '');
    case 'flow':
      return 'Прямой урон увеличивается на ' + (mastery === null ?
        '10/15/20% в зависимости от навыка формы. На 500-м уровне поражает дополнительную цель.' :
        [10,15,20][mastery] + '%' + (mastery === 2 ? ' и поражает дополнительную цель.' : '.'));
    default:
      if (spell.buff_type === 'aura') return 'Сфера срабатывает в конце личного хода и расходует ячейку заклинаний.';
      return typeof spell.description === 'string' ? spell.description : '';
  }
}

export function spellRows(spell = {}, player = {}) {
  if (!spell || typeof spell !== 'object' || Array.isArray(spell)) return [];
  const effect = spell.effects && typeof spell.effects === 'object' && !Array.isArray(spell.effects)
    ? spell.effects : {};
  const data = {...effect, ...spell};
  const kind = variant(spell);
  const form = spell.associated_skills?.[1];
  const element = spellElement(spell);
  const augmented = Boolean(spell._augmentation || spell.improve?.includes('sign_magic_augmentation'));
  const rows = [];
  const put = (label, value) => {
    if (value !== undefined && value !== null && value !== '') {
      rows.push([label, String(value)]);
    }
  };
  put('Вид', kinds[kind]);
  put('Тип воздействия', forms[form] || ({attack:'Атака',dash:'Рывок',buff:'Усиление'}[spell.type]));
  put('Стихия', elements[element]);
  put('Источник', ({Mage:'Магия', Priest:'Молитва', Pray:'Молитва'}[data.magic_type]));
  if (kind === 'clots') put('Стоимость', '2 ОД и 1 ячейка; выпуск — 1 ОД');
  else if (kind === 'palms') put('Стоимость', '3 ОД и 1 ячейка');
  else if (kind === 'short_dash') put('Стоимость', '1 ОД и 1 ячейка');
  else if (kind === 'maintained') put('Стоимость', '3 ОД; поддержание — 1 ячейка за ход');
  else if (typeof spell.cost === 'number') {
    put('Стоимость', spell.cost + ' ОД и 1 ячейка');
    if (spell.buff_type === 'aura') put('Поддержание', '1 ячейка в конце хода');
  }
  if (kind === 'sphere' || kind === 'maintained') {
    put('Цель', augmented ? 'На себя или союзника в пределах 4 клеток' : 'На себя');
  } else if (typeof data.distance === 'number') {
    const distance = kind === 'short_dash' ? Math.max(1, Math.ceil(data.distance / 2)) : data.distance;
    if (spell.buff_type === 'aura') put('Радиус', distance);
    else put('Дальность', distance);
  }
  if (typeof spell.Can_target_yourself === 'boolean' && !['sphere','maintained'].includes(kind)) {
    put('Можно на себя', spell.Can_target_yourself ? 'Да' : 'Нет');
  }
  if (typeof data.targets === 'number') {
    const additional = kind === 'flow' && tier(player, 'sign_ray') === 2 ? 1 : 0;
    put('Целей', data.targets + additional);
  }
  if (data.damage !== undefined) {
    const damageLabel = kind === 'sphere' ? 'Основа щита' : spell.buff_type === 'weapon' ?
      'Дополнительный урон' : element === 'life' ? 'Урон / лечение' : 'Урон';
    put(damageLabel, formatAbilityValue(data.damage, 'damage'));
  }
  if (Array.isArray(spell.improve) && spell.improve.length) {
    const improvements = new Map();
    for (const sign of spell.improve) improvements.set(sign, (improvements.get(sign) || 0) + 1);
    put('Аугментации', [...improvements].map(([sign,count]) =>
      formatAbilityValue(sign) + (count > 1 ? ' ×' + count : '')).join(', '));
  }
  const handled = new Set(['type','name','magic_type','buff_type','cost','distance','targets','damage','damage_type',
    'associated_skills','improve','Can_target_yourself','effects','description']);
  // Flatten the current spell payload, retaining real modifiers and omitting runtime markers.
  const extras = Object.fromEntries(Object.entries(data).filter(([key]) => !handled.has(key)));
  for (const [label, amount] of abilityRows(extras)) put(label, amount);
  return rows;
}
