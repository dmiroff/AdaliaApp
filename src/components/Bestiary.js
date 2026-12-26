import { useEffect, useRef, useState } from 'react';
import api from '../http/apiClient';
import cover from '../assets/bestiary/cover.webp';
import fire from '../assets/bestiary/fire-dragon.webp';
import ice from '../assets/bestiary/ice-dragon.webp';
import wind from '../assets/bestiary/wind-dragon.webp';
import stone from '../assets/bestiary/stone-dragon.webp';
import light from '../assets/bestiary/light-dragon.webp';
import dark from '../assets/bestiary/dark-dragon.webp';
import life from '../assets/bestiary/life-dragon.webp';
import death from '../assets/bestiary/death-dragon.webp';
import power from '../assets/bestiary/power-dragon.webp';
import sound from '../assets/bestiary/sound-dragon.webp';
import lightning from '../assets/bestiary/lighting-dragon.webp';
import './Bestiary.css';

const illustrated = new Set([1, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 21, 22, 23, 24, 25, 26, 27, 32, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 130, 131, 132, 135, 136, 137, 138, 139, 140, 141, 142, 143, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 191, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213]);
const portraits = { 173: fire, 178: lightning, 180: ice, 182: wind, 184: stone,
  186: sound, 188: power, 190: life, 192: death, 194: light, 196: dark};
const normalize = value => value.trim().toLowerCase().replaceAll('ё', 'е');
const pageSize = 12;

function Reputation({progress}) {
  const {points, chapters} = progress;
  const next = chapters.find(chapter => points < chapter.threshold);
  return <section className="best-reputation">
    <div className="best-score">
      <span>Дозор Фаргоса</span>
      <strong>Репутация {points}</strong>
    </div>
    <div className="best-scale" aria-label="Главы бестиария">
      {chapters.map(({title, threshold}) => <div key={title} className={points >= threshold ? 'is-open' : ''}
        aria-label={`${title} · ${threshold} · ${points >= threshold ? 'открыта' : 'закрыта'}`}>
        <strong>{threshold}</strong> <span>{title}</span>
      </div>)}
    </div>
    <p>{next ? `Следующая глава «${next.title}» · ещё ${next.threshold - points}` : 'Все главы открыты'}</p>
    <details>
      <summary>Как получить репутацию</summary>
      <p>У внешних ворот Фаргоса выберите боевой контракт дозорного Ренара. После победы вернитесь к нему за наградой. Каждый сданный контракт даёт 1 очко репутации.</p>
      <ol>{chapters.map(({title, threshold}) => <li key={title}>{title} · {threshold}</li>)}</ol>
    </details>
  </section>;
}

function Record({creature, progress}) {
  const image = illustrated.has(creature.id) ? `/assets/bestiary/${creature.id}.webp` : portraits[creature.id];
  return <article className="best-record">
    <div className="best-page">
    {image && <img className="best-portrait" src={image} alt="" />}
    <h3>{creature.name}</h3>
    <p>{creature.description}</p>
    </div>
    <div className="best-page">
    {progress.chapters.map(({title, threshold}, index) => {
      const chapter = creature.chapters[index];
      return <section key={title} className={chapter ? 'best-chapter' : 'best-chapter locked'}>
        <h4>{title}</h4>
        {chapter ? chapter.lines.map(line => <p key={line}>{line}</p>) : <span>Репутация {threshold}</span>}
      </section>;
    })}
    </div>
  </article>;
}

export default function Bestiary() {
  const [book, setBook] = useState(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const [entry, setEntry] = useState(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const top = useRef(null);
  const touch = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    const path = selected === null ? '/character/bestiary' : `/character/bestiary/${selected}`;
    setError(false);
    api.get(path, {signal: controller.signal}).then(({data}) => {
      if (controller.signal.aborted) return;
      if (selected === null) setBook(data);
      else {
        setEntry(data.creature);
        setBook(current => ({...current, progress: data.progress}));
      }
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [selected, revision]);

  const open = id => {
    setEntry(null);
    setSelected(id);
    top.current?.focus({preventScroll: true});
    top.current?.scrollIntoView?.({block: 'nearest'});
  };
  const names = book?.entries.filter(item => normalize(item.name).includes(normalize(query))) || [];
  const index = names.findIndex(item => item.id === selected);
  const turn = offset => {
    const next = names[index + offset];
    if (next) {
      setPage(Math.floor((index + offset) / pageSize));
      open(next.id);
    }
  };
  const count = Math.ceil(names.length / pageSize);
  return <section className="best-book" aria-label="Бестиарий">
    <header className="best-cover">
      <img src={cover} alt="" />
      <h2>Бестиарий</h2>
    </header>
    {book && <Reputation progress={book.progress} />}
    <div className="best-leaf" tabIndex={-1} ref={top}>
      {selected !== null && <button className="best-return" onClick={() => open(null)}>← К списку существ</button>}
      {error ? <div role="alert">Не удалось открыть бестиарий. <button onClick={() => setRevision(n => n + 1)}>Повторить</button></div>
        : !book || (selected !== null && !entry) ? <p role="status">Открываем книгу…</p>
        : entry ? <>
          <div className="best-spread"
            onTouchStart={event => { touch.current = event.touches[0]; }}
            onTouchEnd={event => {
              const start = touch.current;
              touch.current = null;
              if (!start) return;
              const end = event.changedTouches[0];
              const dx = end.clientX - start.clientX;
              if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(end.clientY - start.clientY)) turn(dx < 0 ? 1 : -1);
            }}>
            <Record key={entry.id} creature={entry} progress={book.progress} />
          </div>
          <nav aria-label="Листание книги">
            <button disabled={index <= 0} onClick={() => turn(-1)}>← Назад</button>
            <span>{index + 1} / {names.length}</span>
            <button disabled={index + 1 >= names.length} onClick={() => turn(1)}>Дальше →</button>
          </nav>
        </>
        : <>
          <label className="best-search">Поиск по названию
            <input type="search" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }}
              placeholder="Например, Медуза" />
          </label>
          {!names.length && <p>Существа с таким названием не найдены.</p>}
          <div className="best-index">
            {names.slice(page * pageSize, (page + 1) * pageSize).map(item =>
              <button key={item.id} onClick={() => open(item.id)}>{item.name}</button>)}
          </div>
          {count > 1 && <nav aria-label="Страницы бестиария">
            <button disabled={!page} onClick={() => setPage(n => n - 1)}>Назад</button>
            <span>{page + 1} / {count}</span>
            <button disabled={page + 1 >= count} onClick={() => setPage(n => n + 1)}>Дальше</button>
          </nav>}
        </>}
    </div>
  </section>;
}
