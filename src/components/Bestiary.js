import { useEffect, useRef, useState } from 'react';
import api from '../http/apiClient';
import cover from '../assets/bestiary/cover.webp';
import './Bestiary.css';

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
  const image = `/assets/bestiary/${creature.id}.webp`;
  return <article className="best-record">
    <div className="best-page">
    <img className="best-portrait" src={image} alt={creature.name} />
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
  const search = normalize(query);
  const names = book?.entries.filter(item => normalize(item.name).includes(search)) || [];
  if (search) names.sort((a, b) => Number(normalize(b.name) === search) - Number(normalize(a.name) === search));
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
