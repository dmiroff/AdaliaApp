import {abilityDescription, abilityRows, abilityTitle, formatAbilityValue, visibleAbilities} from './abilityPresentation';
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

test('champion passive descriptions are read from nested effects and technical names are translated', () => {
    const ability = {type:'passive', effects:{description:'Щит поглощает 20% HP по правилам health_shield.'}};
    expect(abilityDescription(ability)).toBe('Щит поглощает 20% здоровья по правилам обычного щита.');
    expect(abilityTitle('Покров Шаликара', {name:'shaliKar_internal'})).toBe('Покров Шаликара');
    expect(abilityTitle('Каменящий взгляд-1234', {})).toBe('Каменящий взгляд');
    const active = {type:'buff', effects:{champion_free_action:true, description:'Следующее действие бесплатно.'}};
    expect(abilityDescription(active)).toBe('Следующее действие бесплатно.');
    expect(abilityRows(active)).toContainEqual(['Следующее действие бесплатно', 'Да']);
});

test('passive chances, attribute formulas, dice and layered effects remain readable', () => {
    const rows = abilityRows({ type:'passive', chance:0.65, effects:{
        current_defence:'-int', burn:0.2, target:'enemy', summon:[142,152],
        'Additional damage':'dlevel', check:{attribute:'charisma',difficulty:13,difficulty_modifier:'level/2',
            failure:{current_action_points:-2},failure_text:'Цель теряет ОД'}
    }});
    expect(rows).toContainEqual(['Шанс срабатывания','65%']);
    expect(rows).toContainEqual(['Класс защиты','− модификатор Интеллекта']);
    expect(rows).toContainEqual(['Горение','20%']);
    expect(rows).toContainEqual(['Призыв','Случайная нежить']);
    expect(rows).toContainEqual(['Дополнительный урон','1d6 и ещё 1d6 за каждые 4 уровня']);
    expect(rows.find(([k]) => k === 'Проверка атрибута')[1]).toContain('Уровень/2');
    expect(JSON.stringify(rows)).not.toMatch(/enemy|level|charisma|summon|dlevel/);
});

test('sign techniques and scalable weapon techniques expose Russian labels and actual amounts', () => {
    const sign = {type:'sign_technique', technique_id:'fire_aim', cost:1,charges:0,max_charges:2,
        skill:'sign_fire',skill_requirement:10};
    expect(abilityDescription(sign,'Точность Огня повышается.')).toBe('Точность Огня повышается.');
    expect(abilityRows(sign)).toContainEqual(['Тип','Приём знака']);
    expect(abilityRows(sign)).toContainEqual(['Заряды','0 / 2']);
    const recovery = {type:'buff',magic_recovery_fraction:0.25,effects:{active_magic_slots:2}};
    expect(abilityRows(recovery)).toContainEqual(['Восстановление от максимума ячеек','25%']);
    expect(abilityRows(recovery)).not.toContainEqual(['Восстановление ячеек заклинаний','2']);
    const aim = {type:'Attack_ability',effects:{attack:5,distance_damage_percent:5,
        distance_damage_max_percent:25,bleed_damage_percent:10,damage_multiplicator:1.5}};
    expect(abilityRows(aim)).toContainEqual(['Бонус к броску атаки','5']);
    expect(abilityRows(aim)).toContainEqual(['Дополнительный урон за клетку дистанции','5%']);
    expect(abilityRows(aim)).toContainEqual(['Предел бонуса за дистанцию','25%']);
    expect(abilityRows(aim)).toContainEqual(['Множитель урона','×1,5']);
});


test('unknown runtime keys and prototype names never become React values', () => {
    expect(abilityRows({type:'passive',effects:{constructor:'unused',toString:'unused'}}))
        .toEqual([['Тип','Пассивное']]);
    expect(formatAbilityValue('constructor','target')).toBe('Особый эффект');
});
