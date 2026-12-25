import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MAP_ROUTE } from '../utils/constants';
import apiClient from '../http/apiClient';
import { GAME_DRAFT_ROUTE, isGameDraftEnabled } from '../utils/gameDraftProtocol';

export default function CharacterQuestJournal() {
  const [quests, setQuests] = useState(null);
  const [error, setError] = useState(false);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    setQuests(null);
    apiClient.get('/character/quests', { signal: controller.signal }).then(({ data }) => {
      if (!Array.isArray(data?.quests)) throw new Error('Invalid quest journal');
      if (!controller.signal.aborted) setQuests(data.quests);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [request]);

  const sections = new Map();
  for (const quest of quests || []) {
    if (!sections.has(quest.group)) sections.set(quest.group, []);
    sections.get(quest.group).push(quest);
  }

  return <section className="character-quest-journal fantasy-paper" aria-labelledby="active-quests-title">
    <header>
      <h2 id="active-quests-title">Активные квесты</h2>
      {isGameDraftEnabled() && <Link className="fantasy-btn" to={GAME_DRAFT_ROUTE}>К игре</Link>}
    </header>
    {error ? <div role="alert">
      <p>Не удалось загрузить квесты.</p>
      <button type="button" className="fantasy-btn" onClick={() => setRequest(value => value + 1)}>Повторить</button>
    </div> : !quests ? <p role="status">Загружаем квесты…</p> : quests.length === 0 ?
      <p>Сейчас нет активных квестов.</p> :
      [...sections].map(([group, entries]) => <section key={group} className="character-quest-group">
        <h3>{group}</h3>
        <ul>{entries.map(quest => <li key={quest.id}>
          <h4>{quest.title}</h4>
          <p className="character-quest-objective">{quest.objective}</p>
          {quest.destination && <Link className="quest-destination"
            to={MAP_ROUTE + '?' + new URLSearchParams({view: 'world', place: quest.destination.id, label: quest.destination.name})}>
            {quest.destination.name} · На карте
          </Link>}
          {quest.progress && <p>Прогресс <strong>{quest.progress.current} / {quest.progress.required}</strong></p>}
          {quest.materials?.length > 0 && <ul aria-label="Требуемые предметы">
            {quest.materials.map(item => {
              const missing = item.missing ?? Math.max(0, item.required - item.current);
              return <li key={item.id}>{item.name} <strong>{item.current} / {item.required}</strong>
                {missing > 0 ? <span> · Не хватает {missing}</span> : <span> · Собрано</span>}
              </li>;
            })}
          </ul>}
        </li>)}</ul>
      </section>)}
  </section>;
}
