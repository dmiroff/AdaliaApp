import {dict_translator} from './Helpers';

const labels = {
    description: 'Описание',
    damage_dice_per_levels: 'Рост урона',
    skill_requirement: 'Требуемый уровень навыка',
    associated_skills: 'Влияющие навыки',
    missing_scale: 'Усиление от недостающего здоровья',
    duration: 'Длительность',
    chance: 'Шанс срабатывания',
    attack: 'Бонус к броску атаки',
    additional_attack: 'Дополнительная точность',
    attack_cost: 'Изменение стоимости атаки',
    add_damage_multiplicator: 'Множитель дополнительного урона',
    damage_multiplicator: 'Множитель урона',
    'Additional damage': 'Дополнительный урон',
    active_magic_slots: 'Восстановление ячеек заклинаний',
    magic_recovery_fraction: 'Восстановление от максимума ячеек',
    add_persuasion: 'Бонус воодушевления',
    bleed_damage_percent: 'Дополнительный урон за стак кровотечения',
    distance_damage_percent: 'Дополнительный урон за клетку дистанции',
    distance_damage_max_percent: 'Предел бонуса за дистанцию',
    current_health_damage_percent: 'Урон от текущего здоровья владельца',
    burn: 'Горение',
    champion_free_action: 'Следующее действие бесплатно',
    champion_mark_prey: 'Метка добычи',
    convert_to_stone: 'Окаменение',
    cumdamage: 'Накопленный урон',
    difficulty_modificator: 'Модификатор сложности',
    difficulty_modifier: 'Модификатор сложности',
    enchant_damage2: 'Дополнительный компонент урона',
    fear: 'Страх',
    pull: 'Притягивание',
    sacrifice: 'Жертва здоровьем',
    synergy: 'Дополнительный эффект',
    safe: 'Спасбросок',
    selfdestruct: 'Самоуничтожение',
    target: 'Цель',
    weapon_area: 'Атака оружием по области',
    magic_resist: 'Сопротивление магии',
    failure_text: 'При провале',
    text: 'Описание',
};
const values = {
    sign_technique: 'Приём знака',
    Dash_forward_ability: 'Рывок вперёд',
    Dash_backward_ability: 'Отступление',
    combo: 'Комбо-атака',
    you: 'На себя',
    enemy: 'Враг',
    int: 'Модификатор Интеллекта',
    wis: 'Модификатор Мудрости',
    '-int': '− модификатор Интеллекта',
    '-wis': '− модификатор Мудрости',
    equality: 'Разница текущего здоровья цели и владельца',
    dlevel: '1d6 и ещё 1d6 за каждые 4 уровня',
    '15%current_health': '15% текущего здоровья',
    'damage*15%*fighter*current_health': '15% текущего здоровья владельца дополнительным уроном',
    'charisma/2 + 1': 'Половина модификатора Харизмы + 1',
};
const summonNames = { 103: 'Светлячок', 112: 'Блуждающий огонёк', 129: 'Кукла колдуна', 139: 'Тень' };
const hidden = new Set(['apply_on', 'name', 'max_charges', 'standalone_attack',
    'technique_id', 'amulet_action', 'amulet_source_id', 'source_id', 'owner_id']);
const labelsForPercent = new Set(['bleed_damage_percent', 'distance_damage_percent',
    'distance_damage_max_percent', 'current_health_damage_percent', 'vampirism', 'regeneration']);
const fractions = new Set(['chance', 'magic_recovery_fraction', 'burn', 'add_persuasion']);
const isHidden = key => key.startsWith('_') || hidden.has(key);
const lookup = (dictionary, key) => Object.prototype.hasOwnProperty.call(dictionary, key)
    ? dictionary[key] : undefined;
const label = key => lookup(labels, key) || lookup(dict_translator, key) || (/[А-Яа-яЁё]/.test(key) ? key : null);
const publicText = text => typeof text === 'string'
    ? text.replace(/при полном HP/g, 'при полном здоровье')
        .replace(/отняла HP/g, 'отняла здоровье')
        .replace(/отнявшего HP/g, 'отнявшего здоровье')
        .replace(/\bHP\b/g, 'здоровья').replace(/\bhealth_shield\b/g, 'обычного щита')
        .replace(/\b[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+\b/g, word =>
            lookup(dict_translator, word) || lookup(values, word) || 'особое свойство')
    : '';
const numberText = value => String(Math.round(value * 10000) / 10000).replace('.', ',');

export const visibleAbilities = abilities => Object.fromEntries(
    Object.entries(abilities || {}).filter(([name, data]) =>
        !name.startsWith('_') && name !== 'Поиск жертвы' &&
        data && typeof data === 'object' && !Array.isArray(data))
);

export const abilityTitle = (name, data) => {
    const title = /[А-Яа-яЁё]/.test(data?.name || '') ? data.name : (lookup(dict_translator, name) || name);
    return /[А-Яа-яЁё]/.test(title) ? title.replace(/-\d+$/, '') : 'Умение';
};

export const abilityDescription = (data, fallback = '') => publicText([
    data?.description, data?.effects?.description, data?.effects?.text, fallback, data?.text,
].find(text => typeof text === 'string' && text.trim()) || '');

export const formatAbilityValue = (value, key) => {
    if (value === null || value === undefined) return '';
    if (key === 'damage_dice_per_levels') return 'Кубик урона за каждые ' + value + ' уровней';
    if (key === 'summon') {
        if (Array.isArray(value)) {
            return value.every(id => (id >= 142 && id <= 153) || id === 213)
                ? 'Случайная нежить' : 'Случайное существо';
        }
        return lookup(summonNames, value) || 'Одно существо';
    }
    if (key === 'enchant_skill1' && value === 'is_player') return '';
    if (typeof value === 'boolean') return value ? 'Да' : 'Нет';
    if (typeof value === 'number') {
        if (fractions.has(key)) return numberText(value * 100) + '%';
        if (labelsForPercent.has(key)) return numberText(value) + '%';
        if (key === 'damage_multiplicator' || key === 'add_damage_multiplicator') return '×' + numberText(value);
        if (key === 'missing_scale') return numberText(value) + ' × доля недостающего здоровья цели';
        return numberText(value);
    }
    if (Array.isArray(value)) return value.map(v => formatAbilityValue(v)).filter(Boolean).join(', ');
    if (typeof value === 'object') return Object.entries(value)
        .filter(([k]) => !isHidden(k) && label(k))
        .map(([k, v]) => [label(k), formatAbilityValue(v, k)]).filter(([, v]) => v)
        .map(([k,v]) => k + ': ' + v).join(' · ');
    if (typeof value === 'string') {
        const translation = lookup(values, value) || lookup(dict_translator, value);
        if (translation) return translation;
        if (/^\d*d\d+(?:[+-]\d+)?$/i.test(value)) return value;
        if (/^[A-Za-z_][A-Za-z_0-9]*$/i.test(value)) return 'Особый эффект';
        // Formula variables can occur alongside arithmetic operators.
        if (!/[А-Яа-яЁё]/.test(value) && /[A-Za-z_]/.test(value)) {
            return value.replace(/[A-Za-z_][A-Za-z_0-9]*/g, word =>
                lookup(dict_translator, word) || lookup(values, word) || 'параметр');
        }
        return publicText(value);
    }
    return String(value);
};

export const abilityRows = data => {
    const rows = [];
    const put = (key, value) => {
        if (value && !rows.some(([k, v]) => k === key && v === value)) rows.push([key, value]);
    };
    const current = data.charges ?? data.max_charges;
    if (current !== undefined && current !== null) {
        put('Заряды', data.max_charges != null && data.max_charges !== current
            ? current + ' / ' + data.max_charges : String(current));
    }
    for (const [key, value] of Object.entries(data)) {
        if (isHidden(key) || key === 'charges' || !label(key)) continue;
        if (key === 'effects' && value && typeof value === 'object' && !Array.isArray(value)) {
            for (const [effect, amount] of Object.entries(value)) {
                if (effect === 'active_magic_slots' && data.magic_recovery_fraction != null) continue;
                if (!isHidden(effect) && label(effect)) put(label(effect), formatAbilityValue(amount, effect));
            }
        } else {
            put(label(key), formatAbilityValue(value, key));
        }
    }
    return rows;
};
