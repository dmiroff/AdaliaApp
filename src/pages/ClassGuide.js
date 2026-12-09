import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import t1Classes from '../data/t1ClassGuide.json';
import t2Guide from '../data/t2ClassGuide.json';
import t3Guide from '../data/t3ClassGuide.json';
import t3Descriptions from '../data/t3ClassDescriptions.json';
import { helpHref } from '../utils/gameHelp';
import './ClassGuide.css';

const bookHref = '/help-books/adalia-class-book.pdf';
const tiers = {
  t1: { label: 'Т1', description: 'Начальные классы, доступные при создании персонажа.', classes: t1Classes },
  t2: { label: 'Т2', description: 'Задания на специализацию Т2 доступны у тренера с 10-го уровня.', classes: t2Guide.classes },
  t3: { label: 'Т3', description: 'Испытания Т3 доступны с 80-го уровня у наставников.', classes: t3Guide.classes },
};

export const classGuideTopics = Object.entries(tiers).flatMap(([tier, group]) =>
  group.classes.map(entry => ({
    id: `class:${tier}:${entry.name}`, tier, title: entry.name, category: 'character',
    body: entry.summary, label: group.label,
    aliases: [group.label, group.label.replace('Т', 'T'), ...(entry.parents || [])],
  })));

export default function ClassGuide({ contentRef, initialTier, selectedClass }) {
  const [tier, setTier] = useState(() => Object.hasOwn(tiers, initialTier) ? initialTier : 't1');
  const [origins, setOrigins] = useState({ t2: '', t3: '' });
  const originRef = useRef(null);
  const selectedRef = useRef(null);
  const focusOrigin = useRef(false);
  const isT1 = tier === 't1';
  const isT2 = tier === 't2';
  const parent = origins[tier] || '';
  const { label, description, classes } = tiers[tier];
  const paths = parent ? classes.filter(entry => entry.parents.includes(parent)) : classes;
  const nextTier = isT1 ? 't2' : isT2 ? 't3' : null;

  useEffect(() => {
    selectedRef.current?.scrollIntoView?.({ block: 'start' });
  }, []);

  useEffect(() => {
    if (!focusOrigin.current) return;
    focusOrigin.current = false;
    contentRef.current?.scrollIntoView?.({ block: 'start' });
    originRef.current?.focus({ preventScroll: true });
  }, [contentRef, tier]);

  const openPath = name => {
    focusOrigin.current = true;
    setOrigins(previous => ({ ...previous, [nextTier]: name }));
    setTier(nextTier);
  };

  return (
    <section className="class-guide" ref={contentRef} data-tier={tier} aria-labelledby="class-guide-title">
      <div className="class-guide__header">
        <div>
          <h2 id="class-guide-title">Дерево классов {label}</h2>
          <p className="class-guide__intro">{description}</p>
          {tier === 't3' && <Link to={helpHref('испытания-т3')}>Как получить класс Т3</Link>}
        </div>
        <a className="class-guide__book" href={bookHref} download>Скачать книгу классов (PDF)</a>
      </div>
      <div className="class-guide__tiers" role="group" aria-label="Ступень развития класса">
        {Object.entries(tiers).map(([key, option]) => (
          <button key={key} type="button" aria-pressed={tier === key}
            onClick={() => setTier(key)}>{option.label}</button>
        ))}
      </div>
      <div className={parent ? 'class-guide__tree' : 'class-guide__catalogue'}>
        {!isT1 && <div className="class-guide__origin">
          <label htmlFor="class-guide-parent">Исходный класс {isT2 ? 'Т1' : 'Т2'}</label>
          <select id="class-guide-parent" ref={originRef} value={parent}
            onChange={event => {
              const name = event.target.value;
              setOrigins(previous => ({ ...previous, [tier]: name }));
            }}>
            <option value="">Все классы {label}</option>
            {isT2 ? t1Classes.map(({ name }) => <option key={name}>{name}</option>) : t3Guide.families.map(family => (
              <optgroup key={family.name} label={family.name}>
                {family.parents.map(name => <option key={name}>{name}</option>)}
              </optgroup>
            ))}
          </select>
        </div>}
        <ul key={`${tier}:${parent}`} className="class-guide__paths"
          aria-label={parent ? `Ветки ${label} для класса «${parent}»` : `Классы ${label}`}>
          {paths.map(({ name, parents = [], pathNote, summary, play, health, healthPerLevel, spellSlots }) => {
            const otherParent = parent && parents.find(origin => origin !== parent);
            const artName = encodeURIComponent(name);
            const fullDescription = tier === 't3' ? t3Descriptions[name] : null;
            return (
              <li key={name}>
                <details className="class-guide__card" open={name === selectedClass || undefined}
                  ref={name === selectedClass ? selectedRef : null}>
                  <summary>
                    <img className="class-guide__art" src={`/help-images/classes/${tier}/${artName}.webp`}
                      alt="" width="640" height="300" loading="lazy" decoding="async" />
                    <span className="class-guide__card-text">
                      <strong>{name}</strong>
                      <span>{summary}</span>
                      {pathNote && <small>{pathNote}</small>}
                      {!parent && parents.length > 0 && <small>Путь из ветки «{parents.join('» / «')}»</small>}
                      {otherParent && <small>Также из ветки «{otherParent}»</small>}
                    </span>
                  </summary>
                  <div className="class-guide__details">
                    {isT1 && <dl className="class-guide__stats">
                      <div><dt>Базовое здоровье</dt><dd>{health} (+{healthPerLevel} за уровень)</dd></div>
                      <div><dt>Базовые ячейки заклинаний</dt><dd>{spellSlots}</dd></div>
                    </dl>}
                    <h3>В бою</h3>
                    <p>{play}</p>
                    {fullDescription && (
                      <details className="class-guide__description">
                        <summary className="class-guide__continue">
                          <span className="class-guide__description-show">Показать полное описание</span>
                          <span className="class-guide__description-hide">Скрыть полное описание</span>
                        </summary>
                        <p className="class-guide__description-text">{fullDescription}</p>
                      </details>
                    )}
                    <div className="class-guide__actions">
                      {nextTier && <button type="button" className="class-guide__continue"
                        onClick={() => openPath(name)}>Посмотреть ветки {tiers[nextTier].label}</button>}
                      <a className="class-guide__continue" href={`/help-images/classes/${tier}-cards/${artName}.webp`}
                        target="_blank" rel="noopener noreferrer" aria-label={`Открыть полную карточку «${name}»`}>
                        Открыть полную карточку ↗
                      </a>
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
