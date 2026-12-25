import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MAP_ROUTE } from '../utils/constants';
import apiClient from '../http/apiClient';
import { GAME_DRAFT_ROUTE, isGameDraftEnabled } from '../utils/gameDraftProtocol';

function QuestProgress({progress, title}) {
  const {current, required} = progress;
  const fraction = required > 0 ? Math.max(0, Math.min(1, current / required)) : 0;
  return <div className="quest-progress">
    <p>Прогресс <strong>{current} / {required}</strong></p>
    {required > 0 && <div className="quest-progress-track" role="progressbar"
      aria-label={title} aria-valuenow={fraction * required} aria-valuemin={0} aria-valuemax={required}>
      <span style={{transform: `scaleX(${fraction})`}}/>
    </div>}
  </div>;
}

function RewardCard({reward, newest}) {
  const ref = useRef(null);
  useEffect(() => {
    if (newest) ref.current.open = true;
  }, [newest]);
  return <details ref={ref} className="quest-reward">
    <summary>{reward.title} · Награда получена</summary>
    <ul>{reward.lines.map((line, index) => <li key={index}>{line}</li>)}</ul>
  </details>;
}

export default function CharacterQuestJournal() {
  const [quests, setQuests] = useState(null);
  const [rewards, setRewards] = useState([]);
  const [error, setError] = useState(false);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const {data} = await apiClient.get('/character/quests', {signal: controller.signal});
        if (!Array.isArray(data?.quests)) throw new Error('Invalid quest journal');
        if (!controller.signal.aborted) {
          setQuests(data.quests);
          setRewards(Array.isArray(data.rewards) ? data.rewards : []);
          setError(false);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        pending = false;
      }
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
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
    {rewards.length > 0 && <section aria-label="Полученные награды">
      {rewards.map((reward, index) => <RewardCard key={reward.id} reward={reward} newest={index === 0}/>)}
    </section>}
    {error && <div role="alert">
      <p>Не удалось загрузить квесты.</p>
      <button type="button" className="fantasy-btn" onClick={() => setRequest(value => value + 1)}>Повторить</button>
    </div>}
    {!quests ? !error && <p role="status">Загружаем квесты…</p> : quests.length === 0 ?
      <p>Сейчас нет активных квестов.</p> :
      [...sections].map(([group, entries]) => <section key={group} className="character-quest-group">
        <h3>{group}</h3>
        <ul>{entries.map(quest => <li key={quest.id}>
          <h4>{quest.title}</h4>
          <p className="character-quest-objective" key={quest.objective}>{quest.objective}</p>
          {quest.destination && <Link className="quest-destination"
            to={MAP_ROUTE + '?' + new URLSearchParams({view: 'world', place: quest.destination.id, label: quest.destination.name})}>
            {quest.destination.name} · На карте
          </Link>}
          {quest.progress && <QuestProgress progress={quest.progress} title={quest.title}/>}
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
