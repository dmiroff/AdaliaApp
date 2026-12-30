import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { buildGlossary, helpHref, helpIdFromHash, searchHelp, splitHelpTerms, validateHelp } from '../utils/gameHelp';
import ClassGuide, { classGuideTopics } from './ClassGuide';
import { GAME_DRAFT_ROUTE, isGameDraftEnabled } from '../utils/gameDraftProtocol';
import Bestiary from '../components/Bestiary';
import { readSession } from '../http/session';
import './Help.css';

const classGuideId = 'дерево-классов';
// The catalogue introductions are standalone answers in the bot. On a continuous
// page the first chapters already cover those steps.
const guideIntroductions = {
  castles: 'В каждой из 11 Обителей есть замок. Чтобы защитить его, придите в Обитель к 20:00 МСК в день осады. В бой с вами пойдут боевые спутники.',
  settlements: 'Помочь со строительством может каждый участник гильдии. Придите в ту же часть Диких Земель, где находится поселение, и внесите материалы в «Сердце поселения».',
  frontier: 'Откройте «Карта» → «Дикие Земли». Перед первым походом проверьте запас и расход гарнизона в «Казне». Чтобы усилить отряд, выберите его в «Армиях» и нажмите «Сопровождать». Для боя за сектор с другой гильдией запишитесь отдельно.',
};

const kindNames = { guide: 'Раздел', attribute: 'Атрибут', skill: 'Навык', talent: 'Талант',
  parameter: 'Параметр', term: 'Механика', eon: 'Эон', handbook: 'Руководство', spell: 'Заклинание',
  trauma: 'Травма', injury: 'Повреждение', profession: 'Ремесло', condition: 'Состояние' };

function HelpText({ text, glossary, currentId, onPreview, once = false }) {
  const seen = new Set();
  return text.split(/\n\s*\n/).map((paragraph, index) => paragraph.startsWith('## ')
    ? <h3 key={index}>{paragraph.slice(3)}</h3>
    : <p key={index}>
        {splitHelpTerms(paragraph, glossary, currentId).map((part, partIndex) => {
          if (typeof part === 'string') return part;
          if (once && seen.has(part.topic)) return part.text;
          seen.add(part.topic);
          return <button key={partIndex} type="button" className="help-term" aria-haspopup="dialog"
              aria-label={`Подробнее: ${part.text}`}
              onMouseEnter={event => onPreview(part.topic, event.currentTarget, 'hover')}
              onFocus={event => onPreview(part.topic, event.currentTarget, 'focus')}
              onClick={event => onPreview(part.topic, event.currentTarget, 'click')}>
              {part.text}
            </button>;
        })}
      </p>);
}

function CopyLink({ id, label = 'Скопировать ссылку на статью' }) {
  const [copied, setCopied] = useState(false);
  return <button type="button" className="help-copy" onClick={async () => {
    try {
      await navigator.clipboard.writeText(new URL(helpHref(id), window.location.origin).href);
      setCopied(true);
    } catch { setCopied(false); }
  }} aria-label={label}>{copied ? '✓ Скопировано' : '↗ Ссылка'}</button>;
}

function SettlementHero({ hero }) {
  return <details className="settlement-hero">
    <summary>Сердце {hero.heart} · <strong>{hero.name}</strong> · {hero.essence}</summary>
    {hero.skills.length ? <dl>
      {hero.skills.map(skill => <React.Fragment key={skill.name}>
        <dt>{skill.name} {skill.level}</dt>
        <dd>{skill.effect}</dd>
      </React.Fragment>)}
    </dl> : <p>Боевой герой. После призыва вступает в гарнизон. Его можно назначить командиром отряда на 20 мест.</p>}
  </details>;
}

function ChapterGuide({ data, section, selected, lookup, glossary, onPreview }) {
  const { key } = useLocation();
  const root = lookup.get(section.root);
  const chapters = data.topics.filter(topic => topic.category === section.id && topic.id !== root.id);
  const rosterPrefix = 'guide-войска-и-герои-поселения-';
  const roster = chapters.filter(topic => topic.id.startsWith(rosterPrefix));
  const contents = chapters.filter(topic => !topic.id.startsWith(rosterPrefix));

  useEffect(() => {
    const target = document.getElementById(selected.id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
  }, [selected.id, key]);

  const entry = (topic, label = topic.title) => <li key={topic.id}>
    <Link to={helpHref(topic.id)} aria-current={selected.id === topic.id ? 'location' : undefined}>
      {label}
    </Link>
  </li>;

  return <main className="game-help guild-guide" id={root.id} tabIndex="-1" aria-labelledby="help-title">
    <nav className="help-sections" aria-label="Разделы справки">
      <Link to="/help">Вся справка</Link>
      {data.categories.filter(item => section.id === 'forge'
        ? ['craft', 'forge'].includes(item.id)
        : guideIntroductions[item.id]).map(item =>
        <Link key={item.id} to={helpHref(item.root)} aria-current={item.id === section.id ? 'page' : undefined}>
          {item.title}
        </Link>)}
    </nav>
    <div className="guild-guide__heading">
      <h1 id="help-title">{root.title}</h1>
      <CopyLink key={root.id} id={root.id} label={`Скопировать ссылку на раздел «${root.title}»`} />
    </div>
    <div className="help-layout">
      <nav className="help-index guild-guide__contents" aria-label="Оглавление">
        <h2>Оглавление</h2>
        <ul>{contents.map(topic => entry(topic))}</ul>
        {roster.length > 0 && <>
          <h3>Войска и герои по стихиям</h3>
          <ul className="guild-guide__roster">{roster.map(topic => entry(topic, topic.title.split(' — ').pop()))}</ul>
        </>}
      </nav>
      <article className="help-article">
        <Link className="guild-guide__return" to={helpHref(root.id)}>↑ Оглавление</Link>
        <div className="help-article__body">
          {data.guideNotices?.[section.id] && <p><strong>{data.guideNotices[section.id]}</strong></p>}
          <p>{guideIntroductions[section.id] || root.body}</p>
          {chapters.map(topic => <section key={topic.id} id={topic.id} tabIndex="-1" aria-labelledby={`${topic.id}-title`}>
            <div className="guild-guide__heading">
              <h2 id={`${topic.id}-title`}>{topic.title}</h2>
              <CopyLink id={topic.id} label={`Скопировать ссылку на раздел «${topic.title}»`} />
            </div>
            <HelpText once text={topic.body} currentId={topic.id} glossary={glossary} onPreview={onPreview} />
            {topic.heroes?.map(hero => <SettlementHero key={hero.name} hero={hero} />)}
            {topic.related.filter(id => lookup.get(id).category !== section.id && id.startsWith('guide-'))
              .map(id => <p key={id}><Link to={helpHref(id)}>{lookup.get(id).title} →</Link></p>)}
          </section>)}
        </div>
        <Link className="guild-guide__end" to={helpHref(root.id)}>↑ К оглавлению</Link>
      </article>
    </div>
  </main>;
}

export default function Help() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [preview, setPreview] = useState(null);
  const searchRef = useRef(null);
  const contentRef = useRef(null);
  const previewRef = useRef(null);
  const previewAnchor = useRef(null);
  const ignoreFocus = useRef(false);
  const ignoreHoverUntil = useRef(0);
  const ignoreScrollUntil = useRef(0);
  const closeTimer = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const selectedId = helpIdFromHash(location.hash) || 'справка';
  const showClassGuide = selectedId === classGuideId;
  const showBestiary = selectedId === 'бестиарий';
  const session = readSession();
  const classParams = new URLSearchParams(location.search);
  const selectedClass = classParams.get('class');
  const selectedTier = classParams.get('tier');

  useEffect(() => {
    if (showClassGuide || showBestiary || data) return undefined;
    const controller = new AbortController();
    setError(false);
    fetch('/help-data.json', { signal: controller.signal, cache: 'no-cache', credentials: 'omit' })
      .then(response => { if (!response.ok) throw new Error('Help unavailable'); return response.json(); })
      .then(value => { if (!controller.signal.aborted) setData(validateHelp(value)); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt, data, showClassGuide, showBestiary]);

  const topics = data?.topics;
  const filtered = useMemo(() => searchHelp(topics || [], query, category), [topics, query, category]);
  const classesFound = useMemo(() => query.trim() ? searchHelp(classGuideTopics, query, category) : [], [query, category]);
  const resultCount = filtered.length + classesFound.length;
  const lookup = useMemo(() => new Map((topics || []).map(topic => [topic.id, topic])), [topics]);
  const selected = lookup.get(selectedId);
  const section = data?.categories.find(item => item.id === selected?.category);
  const showChapterGuide = section?.id === 'forge' || Boolean(guideIntroductions[section?.id]);
  const glossary = useMemo(() => {
    if (!showChapterGuide) return buildGlossary(topics || [], selected);
    // Only reviewed game terms belong here. «Жизнь» in a roster is an element, not a stat.
    return buildGlossary((section.id === 'forge' ? data.forgeTerms : data.guildTerms) || []);
  }, [data, topics, selected, section, showChapterGuide]);
  const isSectionRoot = section?.root === selected?.id;

  const closePreview = useCallback((restoreFocus = false) => {
    clearTimeout(closeTimer.current);
    setPreview(null);
    if (restoreFocus) {
      // Removing the panel reveals the text under the close button. Ignore
      // that synthetic re-entry so it cannot immediately open a different term.
      ignoreHoverUntil.current = Date.now() + 250;
      ignoreFocus.current = true;
      previewAnchor.current?.focus({ preventScroll: true });
      ignoreFocus.current = false;
    }
  }, []);
  const showPreview = (topic, anchor, trigger) => {
    if (trigger === 'focus' && ignoreFocus.current) return;
    if (trigger === 'hover' && Date.now() < ignoreHoverUntil.current) return;
    clearTimeout(closeTimer.current);
    if (trigger === 'click') ignoreScrollUntil.current = Date.now() + 150;
    previewAnchor.current = anchor;
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(360, window.innerWidth - 32);
    const below = rect.bottom + 10;
    const above = below + 360 > window.innerHeight && rect.top > window.innerHeight / 2;
    setPreview({ topic, trigger, left: Math.max(16, Math.min(rect.left, window.innerWidth - width - 16)),
      top: above ? undefined : Math.min(below, window.innerHeight - 120),
      bottom: above ? Math.max(16, window.innerHeight - rect.top + 10) : undefined, width,
      maxHeight: Math.min(340, Math.max(80, (above ? rect.top : window.innerHeight - rect.bottom) - 24)) });
  };
  const leavePreview = () => {
    if (preview?.trigger === 'hover') closeTimer.current = setTimeout(() => closePreview(), 180);
  };

  useEffect(() => {
    if (!preview) return undefined;
    if (preview.trigger === 'click') previewRef.current?.focus({ preventScroll: true });
    const onKey = event => { if (event.key === 'Escape') { event.preventDefault(); closePreview(true); } };
    const onOutside = event => {
      if (!previewRef.current?.contains(event.target) && event.target !== previewAnchor.current) closePreview();
    };
    const onScroll = event => {
      // A term may be clicked immediately after its scroll-into-view. Its
      // queued scroll event must not dismiss the newly opened touch panel.
      if (event.type === 'scroll' && Date.now() < ignoreScrollUntil.current) return;
      if (!(event.target instanceof Node) || !previewRef.current?.contains(event.target)) closePreview();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onOutside);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onOutside);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      clearTimeout(closeTimer.current);
    };
  }, [preview, closePreview]);

  useEffect(() => {
    const title = document.title;
    return () => { document.title = title; clearTimeout(closeTimer.current); };
  }, []);
  useEffect(() => {
    closePreview();
    if (showBestiary || showClassGuide || selected) {
      if (selected) setCategory(section?.id || 'all');
      const title = showBestiary ? 'Бестиарий' : showClassGuide ? 'Дерево классов' : selected.title;
      document.title = `${title} — Справка Адалии`;
      // Direct links and browser Back/Forward keep the selected section visible.
      if (location.hash && !showChapterGuide && !(showClassGuide && selectedClass)) {
        contentRef.current?.scrollIntoView?.({ behavior: 'auto', block: 'start' });
      }
    }
  }, [selected, section, showClassGuide, showBestiary, showChapterGuide, selectedClass, location.hash, closePreview]);

  const openTopic = id => {
    closePreview();
    navigate(helpHref(id));
  };
  const chooseCategory = value => {
    setCategory(value);
    if (!query && value !== 'all') openTopic(data.categories.find(item => item.id === value).root);
  };

  const previewPanel = preview && <div ref={previewRef} className="help-preview" role="dialog" tabIndex="-1" aria-modal="false"
      aria-labelledby="help-preview-title" style={{ left: preview.left, top: preview.top, bottom: preview.bottom, width: preview.width, maxHeight: preview.maxHeight }}
      onMouseEnter={() => clearTimeout(closeTimer.current)} onMouseLeave={leavePreview}>
      <div className="help-preview__heading"><strong id="help-preview-title">{preview.topic.title}</strong>
        <button type="button" aria-label="Закрыть подсказку" onClick={() => closePreview(true)}>×</button></div>
      <p>{preview.topic.body.length > 600 ? `${preview.topic.body.slice(0, 600)}…` : preview.topic.body}</p>
      <button type="button" className="help-preview__link" onClick={() => openTopic(preview.topic.chapter || preview.topic.id)}>Открыть статью →</button>
    </div>;

  if (showChapterGuide) {
    return <>
      <ChapterGuide data={data} section={section} selected={selected} lookup={lookup}
        glossary={glossary} onPreview={showPreview} />
      {previewPanel}
    </>;
  }

  return <main className="game-help" aria-labelledby="help-title">
    <header className="help-hero">
      <div className="help-hero__seal" aria-hidden="true">А</div>
      <div><div className="help-eyebrow">АДАЛИЯ · ЗАПАДНЫЙ ФРОНТИР</div>
        <h1 id="help-title">Справочник искателя</h1>
        <p>Всё, что пригодится по ту сторону городских ворот.</p>
      </div>
      <span className="help-hero__note">Статьи доступны всем<br />Для бестиария нужен вход</span>
    </header>
    <nav className="help-sections" aria-label="Разделы справочника">
      <Link to="/help" aria-current={!showClassGuide && !showBestiary ? 'page' : undefined}>Статьи справки</Link>
      <Link to={helpHref(classGuideId)} aria-current={showClassGuide ? 'page' : undefined}>Дерево классов</Link>
      <Link to={helpHref('бестиарий')} aria-current={showBestiary ? 'page' : undefined}>Бестиарий</Link>
      {isGameDraftEnabled() && <Link to={GAME_DRAFT_ROUTE}>К игре</Link>}
    </nav>

    {showBestiary ? <div ref={contentRef}>
      {session.accessToken ? <Bestiary key={session.id} /> :
        <p className="help-status">Войдите в игру, чтобы открыть бестиарий своего персонажа.</p>}
    </div> : showClassGuide ? <ClassGuide key={location.search} contentRef={contentRef}
      initialTier={selectedTier} selectedClass={selectedClass} /> : error ? <div className="help-status" role="alert"><h2>Справка пока не загрузилась</h2>
      <p>Проверьте соединение и попробуйте ещё раз.</p>
      <button type="button" className="fantasy-btn" onClick={() => setAttempt(value => value + 1)}>Повторить</button>
    </div> : !data ? <p className="help-status" role="status">Открываем справочник…</p> : <>
      <div className="help-search">
        <label htmlFor="help-search">Что хотите узнать?</label>
        <div className="help-search__field"><span aria-hidden="true">⌕</span>
          <input ref={searchRef} id="help-search" type="search" value={query}
            placeholder="Сила, магия, талант, класс…" onChange={event => setQuery(event.target.value)} />
          {query && <button type="button" aria-label="Очистить поиск" onClick={() => { setQuery(''); searchRef.current.focus(); }}>×</button>}
        </div>
        <p>Подчёркнутый термин — подсказка. Наведите мышь или нажмите на телефоне.</p>
      </div>
      <nav className="help-categories" aria-label="Темы справки">
        <button type="button" className={category === 'all' ? 'is-active' : ''}
          aria-pressed={category === 'all'} onClick={() => chooseCategory('all')}>Все темы</button>
        {data.categories.map(item => <button key={item.id} type="button" aria-pressed={category === item.id}
          className={category === item.id ? 'is-active' : ''} onClick={() => chooseCategory(item.id)}>
          <span aria-hidden="true">{item.icon}</span> {item.title}
        </button>)}
      </nav>
      <div className="help-layout">
        <aside className="help-index" aria-label="Статьи справки">
          <div className="help-index__heading"><h2>{query ? 'Результаты поиска' : 'Оглавление'}</h2>
            <span role="status" aria-live="polite">{resultCount}</span></div>
          {resultCount ? <ul>{filtered.map(topic => <li key={topic.id}>
            <Link to={helpHref(topic.id)} aria-current={selectedId === topic.id ? 'page' : undefined}
              className={selectedId === topic.id ? 'is-active' : ''}>
              <span>{topic.title}</span><small>{kindNames[topic.kind]}</small>
            </Link>
          </li>)}
            {classesFound.map(topic => <li key={topic.id}>
              <Link to={`/help?${new URLSearchParams({ tier: topic.tier, class: topic.title })}#${encodeURIComponent(classGuideId)}`}>
                <span>{topic.title}</span><small>Класс {topic.label}</small>
              </Link>
            </li>)}
          </ul> : <div className="help-empty"><p>Ничего не найдено.</p>
            <button type="button" onClick={() => { setQuery(''); setCategory('all'); }}>Сбросить поиск и фильтр</button>
          </div>}
        </aside>
        <article className="help-article" ref={contentRef} tabIndex="-1" aria-labelledby="help-article-title">
          {selected ? <>
            <div className="help-article__breadcrumb"><Link to={helpHref('справка')}>Справка</Link>
              {section && <><span aria-hidden="true">/</span>
                {isSectionRoot ? <span>{section.title}</span> : <Link to={helpHref(section.root)}>{section.title}</Link>}
              </>}
            </div>
            <div className="help-article__heading"><div>
              <span className="help-eyebrow">{kindNames[selected.kind]}</span>
              <h2 id="help-article-title">{selected.title}</h2>
            </div><CopyLink key={selected.id} id={selected.id} /></div>
            <div className="help-article__body" onMouseLeave={leavePreview}>
              <HelpText text={selected.body} glossary={glossary} currentId={selected.id} onPreview={showPreview} />
              {selected.id === 'классы' && <p><Link to={helpHref(classGuideId)}>Открыть карточки классов Т1–Т3 →</Link></p>}
              {selected.id === 'испытания-т3' && <p><Link to={helpHref(classGuideId)}>Открыть дерево классов →</Link></p>}
            </div>
            {selected.images?.map(picture => <figure className="help-map" key={picture.src}>
              <a href={picture.src} target="_blank" rel="noopener noreferrer" aria-label={`Открыть карту: ${picture.alt}`}>
                <img src={picture.src} alt={picture.alt} loading="lazy" />
              </a><figcaption>{picture.alt} · Нажмите, чтобы рассмотреть</figcaption>
            </figure>)}
            {selected.related.length > 0 && <section className="help-related" aria-label="Связанные статьи">
              <h3>{isSectionRoot ? 'В этом разделе' : 'Читать дальше'}</h3><div>{selected.related.map(id => <Link key={id} to={helpHref(id)}>
                {lookup.get(id).title}<span aria-hidden="true">↗</span>
              </Link>)}</div>
            </section>}
            <div className="help-article__footer">Правила сверены с механиками игры · {new Date(`${data.reviewedOn}T12:00:00`).toLocaleDateString('ru-RU')}</div>
          </> : <><h2 id="help-article-title">Раздел не найден</h2><p>Возможно, ссылка устарела.</p>
            <Link to={helpHref('справка')}>Открыть оглавление</Link></>}
        </article>
      </div>
    </>}
    {previewPanel}
  </main>;
}
