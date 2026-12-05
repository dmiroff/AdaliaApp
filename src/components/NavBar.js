import {isPlayerShopsEnabled} from '../utils/playerShops';
import {isT3BuilderEnabled} from '../utils/t3Builder';
import { isPlayerEventsEnabled } from '../utils/playerEvents';
import { GAME_DRAFT_ROUTE, isGameDraftEnabled } from '../utils/gameDraftProtocol';
import { observer } from "mobx-react-lite";
import { useContext, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Nav, Navbar, Button, Offcanvas } from "react-bootstrap";
import SettingsModal from "./SettingsModal";
import apiClient from "../http/apiClient";
import { Context } from "../index";

const navigationItems = [
  ["/inventory", "Инвентарь"],
  ["/character", "Персонаж"],
  ["/guild", "Гильдия"],
  ["/map", "Карта"],
  ...(isPlayerEventsEnabled() ? [["/player-events", "Ивенты игроков"]] : []),
  ["/rating", "Рейтинг"],
  ["/trade", "Торговля"],
  ...(isPlayerShopsEnabled() ? [["/player-shops", "Лавки игроков"]] : []),
  ["/donation", "💎 Магазин"],
  ["/help", "📖 Справка"],
];

const mobilePrimaryItems = [
  ["/inventory", "🎒", "Инвентарь"],
  ["/character", "🛡️", "Персонаж"],
  ["/guild", "🏰", "Гильдия"],
];

const mobileMoreItems = [
  ["/map", "🗺️", "Карта"],
  ...(isPlayerEventsEnabled() ? [["/player-events", "🎪", "Ивенты"]] : []),
  ["/rating", "🏆", "Рейтинг"],
  ["/trade", "⚖️", "Торговля"],
  ...(isPlayerShopsEnabled() ? [["/player-shops", "🏪", "Лавки игроков"]] : []),
  ["/donation", "💎", "Магазин"],
  ["/help", "📖", "Справка"],
];

const NavBar = observer(() => {
  const { user } = useContext(Context);
  const navigate = useNavigate();
  const location = useLocation();
  const [showSettings, setShowSettings] = useState(false);
  const [showMobileMore, setShowMobileMore] = useState(false);
  const [canPlayNavyi, setCanPlayNavyi] = useState(false);

  useEffect(() => {
    setCanPlayNavyi(false);
    if (!user.IsAuth || user.PolygonOnly || window.location.hostname !== 'test.adaliagame.ru') return;
    const controller = new AbortController();
    let pending = false;
    const checkAccess = async () => {
      if (pending || !localStorage.getItem('access_token')) return;
      pending = true;
      try {
        const response = await apiClient.get('/navyi/api/access', {
          baseURL: '', signal: controller.signal,
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (!controller.signal.aborted) setCanPlayNavyi(response.data?.can_play === true || (response.data?.can_play === undefined && response.data?.is_admin === true));
      } catch (_) {
        if (!controller.signal.aborted) setCanPlayNavyi(false);
      } finally { pending = false; }
    };
    checkAccess();
    window.addEventListener('focus', checkAccess);
    const timer = window.setInterval(checkAccess, 60000);
    return () => {
      controller.abort();
      window.removeEventListener('focus', checkAccess);
      window.clearInterval(timer);
    };
  }, [user.IsAuth, user.PolygonOnly, user.user.id, location.pathname]);

  useEffect(() => {
    document.body.classList.toggle("has-mobile-bottom-nav", user.IsAuth);
    return () => document.body.classList.remove("has-mobile-bottom-nav");
  }, [user.IsAuth]);

  const handleSettingsClick = () => {
    setShowMobileMore(false);
    setShowSettings(true);
  };

  const handleNavLinkClick = (path) => {
    setShowMobileMore(false);
    if (path === '/navyi/') {
      window.location.assign(path);
      return;
    }
    navigate(path);
  };

  const trialLinks = isT3BuilderEnabled() ? [['/t3', '🧪 Сборка Т3']] : [];
  const frontierLinks = user.FrontierAvailable ? [['/map', '🗺️', 'Карта']] : [];
  const desktopItems = user.PolygonOnly ? [[GAME_DRAFT_ROUTE, 'Игровой чат'], ...trialLinks, ...frontierLinks.map(([path,,label])=>[path,label])] : [...trialLinks, ...(isGameDraftEnabled() ? [[GAME_DRAFT_ROUTE, 'Игровой чат'], ...navigationItems] : navigationItems), ...(canPlayNavyi ? [['/navyi/', '🌲 Навьи тропы']] : [])];
  const primaryItems = user.PolygonOnly ? [[GAME_DRAFT_ROUTE, '✉️', 'Игровой чат'], ['/t3', '🧪', 'Сборка Т3'], ...frontierLinks] : mobilePrimaryItems;
  const moreItems = user.PolygonOnly ? [] : [...(isT3BuilderEnabled() ? [['/t3', '🧪', 'Сборка Т3']] : []), ...(isGameDraftEnabled() ? [[GAME_DRAFT_ROUTE, '✉️', 'Игровой чат'], ...mobileMoreItems] : mobileMoreItems), ...(canPlayNavyi ? [['/navyi/', '🌲', 'Навьи тропы']] : [])];
  const moreSectionIsActive = moreItems.some(([path]) => location.pathname.startsWith(path));

  return (
    <>
      <Navbar 
        className="fantasy-navbar"
        variant="light"
      >
        <div className="fantasy-navbar__inner">
          <Navbar.Brand onClick={() => handleNavLinkClick(user.IsAuth ? (user.PolygonOnly ? '/t3' : '/inventory') : '/notauth')}>
            <span className="fantasy-navbar__crest" aria-hidden="true">A</span>
            <span className="fantasy-navbar__title">Адалия</span>
          </Navbar.Brand>

          {!user.IsAuth && <Link className="fantasy-navbar__link nav-link" style={{ width: 'auto', marginLeft: 'auto' }} to="/help">
            📖 Справка
          </Link>}

          {user.IsAuth && (
            <div className="fantasy-navbar__desktop d-none d-lg-flex">
              <Nav className="fantasy-navbar__links">
                {desktopItems.map(([path, label]) => (
                  <Nav.Link
                    key={path}
                    active={location.pathname.startsWith(path)}
                    onClick={() => handleNavLinkClick(path)}
                    className="fantasy-navbar__link"
                  >
                    {label}
                  </Nav.Link>
                ))}
              </Nav>

              {!user.PolygonOnly && <Button
                onClick={handleSettingsClick}
                className="fantasy-navbar__settings"
                title="Настройки"
                aria-label="Настройки"
              >
                <span aria-hidden="true">⚙️</span>
              </Button>}
            </div>
          )}
        </div>
      </Navbar>

      {user.IsAuth && (
        <nav className="mobile-bottom-nav d-lg-none" aria-label="Основная навигация" style={user.PolygonOnly ? {gridTemplateColumns:`repeat(${primaryItems.length},minmax(0,1fr))`} : undefined}>
          {primaryItems.map(([path, icon, label]) => (
            <button
              key={path}
              type="button"
              className={`mobile-bottom-nav__item ${location.pathname.startsWith(path) ? "is-active" : ""}`}
              onClick={() => handleNavLinkClick(path)}
              aria-current={location.pathname.startsWith(path) ? "page" : undefined}
            >
              <span className="mobile-bottom-nav__icon" aria-hidden="true">{icon}</span>
              <span>{label}</span>
            </button>
          ))}
          {!user.PolygonOnly && <button
            type="button"
            className={`mobile-bottom-nav__item ${moreSectionIsActive ? "is-active" : ""}`}
            onClick={() => setShowMobileMore(true)}
            aria-expanded={showMobileMore}
            aria-controls="mobile-more-navigation"
          >
            <span className="mobile-bottom-nav__icon" aria-hidden="true">☰</span>
            <span>Ещё</span>
          </button>}
        </nav>
      )}

      <Offcanvas
        id="mobile-more-navigation"
        show={showMobileMore}
        onHide={() => setShowMobileMore(false)}
        placement="bottom"
        className="mobile-more-sheet d-lg-none"
        aria-labelledby="mobile-more-title"
      >
        <Offcanvas.Header closeButton>
          <Offcanvas.Title id="mobile-more-title">Разделы Адалии</Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body>
          <div className="mobile-more-sheet__grid">
            {moreItems.map(([path, icon, label]) => (
              <button
                key={path}
                type="button"
                className={location.pathname.startsWith(path) ? "is-active" : ""}
                onClick={() => handleNavLinkClick(path)}
              >
                <span aria-hidden="true">{icon}</span>
                <span>{label}</span>
              </button>
            ))}
          </div>
          <Button className="mobile-more-sheet__settings" onClick={handleSettingsClick}>
            <span aria-hidden="true">⚙️</span>
            Настройки
          </Button>
        </Offcanvas.Body>
      </Offcanvas>

      {user.IsAuth && (
        <SettingsModal
          show={showSettings}
          onHide={() => setShowSettings(false)}
        />
      )}
    </>
  );
});

export default NavBar;
