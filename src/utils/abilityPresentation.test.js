import {abilityDescription, abilityRows, visibleAbilities} from './abilityPresentation';
test('ability cards translate nested effects and show charges once', () => {
    const rows = abilityRows({type:'Attack_ability', charges:100, max_charges:100, skill:'medicine', effects:{attacks:'combo'}});
    expect(rows.filter(([key]) => key==='Заряды')).toEqual([['Заряды','100']]);
    expect(JSON.stringify(rows)).toContain('Комбо-атака');
    expect(JSON.stringify(rows)).toContain('Медицина');
    expect(JSON.stringify(rows)).not.toMatch(/Attack_ability|medicine|combo/);
});
test('fire breath scaling is readable and internal fields stay hidden', () => {
    const rows = abilityRows({standalone_attack:true, apply_on:[4,5,6], effects:{damage:'1d6', damage_dice_per_levels:5, damage_type:'fire', associated_skills:['sign_fire']}});
    expect(JSON.stringify(rows)).toContain('каждые 5 уровней');
    expect(JSON.stringify(rows)).not.toMatch(/standalone_attack|apply_on|damage_dice_per_levels|sign_fire/);
});
test('different current and maximum charges are presented together', () => {
    expect(abilityRows({charges:1,max_charges:2})).toEqual([['Заряды','1 / 2']]);
});

test('vampire strike keeps player charges and hides monster roll metadata', () => {
    const rows = abilityRows({type:'Attack_ability', apply_on:[1,2,3,4,5,6], charges:2, max_charges:2, effects:{vampirism:50, apply_on:[1,2,3,4,5,6]}});
    expect(rows.filter(([key]) => key==='Заряды')).toEqual([['Заряды','2']]);
    expect(JSON.stringify(rows)).toContain('Вампиризм');
    expect(JSON.stringify(rows)).not.toContain('apply_on');
    expect(JSON.stringify(rows)).not.toContain('1, 2, 3, 4, 5, 6');
});

test('character ability cards hide runtime counters but retain the public resurrection', () => {
    const abilities = {
        __scarecrow_amulet__: {type: 'passive', used: 1},
        _other_counter: {type: 'passive'},
        'Соломенное возрождение': {type: 'passive', description: 'Воскрешение за бой.'},
        'Мастер оружия': {type: 'passive', effects: {text: 'Бонус к оружию.'}},
    };
    expect(Object.keys(visibleAbilities(abilities))).toEqual(['Соломенное возрождение', 'Мастер оружия']);
    expect(abilities.__scarecrow_amulet__.used).toBe(1);
    expect(abilityDescription(abilities['Мастер оружия'], 'Запасное описание')).toBe('Бонус к оружию.');
    expect(abilityDescription(abilities['Соломенное возрождение'])).toBe('Воскрешение за бой.');
});

test('technical ids in nested effects are hidden even if their names contain digits', () => {
    const rows = abilityRows({ type: 'passive', effects: { _state: true, unknown_2: 1,
        amulet_action: 1603, text: 'Бонус к оружию.' } });
    expect(rows).toEqual([['Тип', 'Пассивное'], ['Описание', 'Бонус к оружию.']]);
});
