import {spellRows} from './spellPresentation';
import {spellElement, preparedSpellBook} from './spellBook';
import {talentDefinition, talentEffectText, talentEntries, talentRequirements} from './talentPresentation';
import catalogue from '../data/publicTalentCatalogue.json';

test('mastery forms show effective range, cost, target and augmentation', () => {
  const samples = {
    short_dash: {distance:3, _spell_variant:'short_dash'},
    flow: {targets:2, _spell_variant:'flow'},
    clots: {_spell_variant:'clots'},
    sphere: {effects:{damage:'6d6',damage_type:'fire'}, _spell_variant:'sphere', buff_type:'aura',cost:3},
    maintained: {_spell_variant:'maintained'},
  };
  const sample = variant => samples[variant];
  expect(Object.fromEntries(spellRows(sample('short_dash')))).toMatchObject({'Дальность':'2', 'Стоимость':'1 ОД и 1 ячейка'});
  expect(Object.fromEntries(spellRows(sample('flow'), {sign_ray:500}))).toMatchObject({'Целей':'3'});
  expect(Object.fromEntries(spellRows(sample('clots'))).Стоимость).toContain('выпуск — 1 ОД');
  expect(Object.fromEntries(spellRows({...sample('sphere'), _augmentation:true}))).toMatchObject({'Цель':'На себя или союзника в пределах 4 клеток', 'Основа щита':'6d6'});
  expect(Object.fromEntries(spellRows(sample('maintained'))).Стоимость).toContain('1 ячейка за ход');
  expect(spellElement({effects:{damage_type:'bludge'}})).toBe('stone');
  expect(preparedSpellBook('{"Мой луч":{}}')).toEqual({'Мой луч':{}});
  expect(preparedSpellBook('bad')).toEqual({});
});

test('talents use canonical descriptions and count active and inactive ranks', () => {
  expect(Object.keys(catalogue)).toHaveLength(184);
  for (const data of Object.values(catalogue)) {
    expect(data.effects).toBeTruthy();
    expect(talentEffectText(data.effects)).not.toMatch(/[A-Za-z_]/);
  }
  expect(talentDefinition('Живучесть').effects).toContain('на 2 за уровень');
  expect(talentDefinition('Двойная формула').effects).toContain('50%');
  expect(talentEntries(['Живучесть','Живучесть'], ['Живучесть'])).toEqual([{name:'Живучесть',active:2,inactive:1}]);
  expect(talentDefinition('Частный талант', {'Частный талант':{effects:'Данные профиля'}}).effects).toBe('Данные профиля');
  expect(talentRequirements({constitution:[10,14,18]})).toBe('Телосложение 10 / 14 / 18');
});
