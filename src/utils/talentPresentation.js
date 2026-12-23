import {talents_dict} from './Helpers';

const attributes = {
  strength: 'Сила', constitution: 'Телосложение', agility: 'Ловкость',
  wisdom: 'Мудрость', intelligence: 'Интеллект', perception: 'Восприятие',
  charisma: 'Харизма', luck: 'Удача',
};

export function talentRequirements(requirements = {}) {
  return Object.entries(requirements || {})
    .filter(([name]) => Object.prototype.hasOwnProperty.call(attributes, name))
    .map(([name, value]) => attributes[name] + ' ' + (Array.isArray(value) ? value.join(' / ') : value))
    .join(' · ');
}

export function talentDefinition(name, details = {}) {
  const owned = Object.prototype.hasOwnProperty.call(details || {}, name) ? details[name] : null;
  return owned || (Object.prototype.hasOwnProperty.call(talents_dict, name) ? talents_dict[name] : {});
}

export function talentEntries(active, inactive) {
  const counts = new Map();
  for (const [names, status] of [[active, 'active'], [inactive, 'inactive']]) {
    for (const name of Array.isArray(names) ? names : []) {
      if (typeof name !== 'string' || !name.trim() || name.startsWith('_')) continue;
      const row = counts.get(name) || {name, active: 0, inactive: 0};
      row[status]++;
      counts.set(name, row);
    }
  }
  return [...counts.values()];
}

export function talentEffectText(text) {
  return typeof text === 'string' ? text
    .replace('int(модификатор Харизмы / 2 + 1) ОД; int отбрасывает дробную часть.',
             '(модификатор Харизмы / 2 + 1) ОД с отбрасыванием дробной части.')
    .replace(/\bHP\b/g, 'здоровья') : '';
}
