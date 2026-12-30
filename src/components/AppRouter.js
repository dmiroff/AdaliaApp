import React, { useContext, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { Context } from "../index";
import { authRoutes, publicRoutes } from "../routes";
import { observer } from "mobx-react-lite";
import { Spinner } from "react-bootstrap";
import Login from '../pages/NotAuth';
import apiClient from '../http/apiClient';
import AuthCallback from '../pages/AuthCallback';
import {clearSession, readSession, isSessionCurrent, playerId, subscribeSession} from '../http/session';
import { GAME_DRAFT_ROUTE, isGameDraftEnabled } from '../utils/gameDraftProtocol';
import { TERMS_ROUTE } from '../utils/constants';

const SignTechniques = React.lazy(() => import('../pages/SignTechniques'));
const PlayerEvents = React.lazy(() => import('../pages/PlayerEvents'));
const Admin = React.lazy(() => import('../pages/Admin'));
const Inventory = React.lazy(() => import('../pages/Inventory'));
const Character = React.lazy(() => import('../pages/Character'));
const Rating = React.lazy(() => import('../pages/Rating'));
const Prepare = React.lazy(() => import('../pages/Prepare'));
const PlayerShops = React.lazy(() => import('../pages/PlayerShops'));
const Trade = React.lazy(() => import('../pages/Trade'));
const Map = React.lazy(() => import('../pages/Map'));
const Donation = React.lazy(() => import('../pages/Shop'));
const ItemPage = React.lazy(() => import('../pages/ItemPage'));
const Guild = React.lazy(() => import('../pages/Guild'));
const TermsAndPrivacyPage = React.lazy(() => import('../pages/TermsAndPrivacyPage'));
const Help = React.lazy(() => import('../pages/Help'));
const T3Builder = React.lazy(() => import('../pages/T3Builder'));
const GameDraft = React.lazy(() => import('../pages/GameDraft'));
const polygonRouteAllowed = (path, frontier) =>
    ['/t3', GAME_DRAFT_ROUTE, '/help', TERMS_ROUTE].includes(path) || (frontier && path === '/map');

const LoadingScreen = ({ message = "Загружаем Адалию…" }) => (
    <div className="app-loading" role="status" aria-live="polite">
        <div className="app-loading__emblem" aria-hidden="true">A</div>
        <Spinner animation="border" className="app-loading__spinner" />
        <p>{message}</p>
    </div>
);

const LegacyAuthRedirect = () => {
    const { id, token } = useParams();
    return <Navigate to={`/auth/${id}/${token}`} replace />;
};

const ProtectedRoute = ({ user, pathname, loading, children }) => {
    if (user.PolygonOnly && !polygonRouteAllowed(pathname, user.FrontierAvailable)) {
        return <Navigate to="/t3" replace />;
    }
    if (loading) return <LoadingScreen message="Проверяем вход…" />;
    return user.IsAuth ? children : <Navigate to="/notauth" replace />;
};

const AppRouter = observer(() => {
    const { user } = useContext(Context);
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const [isChecking, setIsChecking] = useState(true);
    const [isInitialized, setIsInitialized] = useState(false);
    const [authError, setAuthError] = useState(false);
    const authRequest = useRef(0);
    const [sessionRevision, setSessionRevision] = useState(0);
    useEffect(() => subscribeSession(() => {
        authRequest.current += 1;
        setIsChecking(true);
        setIsInitialized(false);
        setAuthError(false);
        setSessionRevision(revision => revision + 1);
    }), []);
    const gameEnabled = isGameDraftEnabled();
    const isPlayRoute = gameEnabled && pathname === GAME_DRAFT_ROUTE;
    const isPublicInfo = pathname === '/help' || pathname === TERMS_ROUTE;
    const isAuthPath = pathname.startsWith('/auth/') || pathname.startsWith('/api/auth/');
    const isPublicRoute = isPlayRoute || isPublicInfo || isAuthPath ||
        ['/notauth', '/auth', '/'].includes(pathname);

    const verifyToken = useCallback(async () => {
        try {
            const response = await apiClient.get('/verify');
            return { valid: true, data: response.data };
        } catch (error) {
            return { valid: false, connectionError: ![401, 403].includes(error.response?.status) };
        }
    }, []);

    const checkAuth = useCallback(async () => {
        const request = ++authRequest.current;
        const session = readSession();
        setIsChecking(true);
        setAuthError(false);
        
        try {
            if (isAuthPath) return;
            
            if (!session.accessToken || !session.id) {
                user.setIsAuth(false);
                user.reset?.();
                if (!isPublicRoute) {
                    navigate('/notauth', {replace: true});
                }
                return;
            }
            
            const verifyResult = await verifyToken();
            if (request !== authRequest.current || !isSessionCurrent(session)) return;
            
            if (verifyResult.connectionError) {
                setAuthError(true);
                return;
            }
            if (verifyResult.valid && playerId(verifyResult.data?.player_id) === session.id) {
                const polygonOnly = verifyResult.data?.polygon_only === true;
                const frontierAvailable = verifyResult.data?.frontier_access === true;
                user.setPolygonOnly?.(polygonOnly);
                user.setFrontierAccess?.(frontierAvailable, verifyResult.data?.frontier_admin === true);
                if (!isPublicInfo && !polygonOnly && window.location.hostname === 'test.adaliagame.ru' && sessionStorage.getItem('navyi_return') === '1') {
                    sessionStorage.removeItem('navyi_return');
                    window.location.assign('/navyi/');
                    return;
                }
                user.setIsAuth(true);
                user.setUser(session.id);
                if (polygonOnly && !polygonRouteAllowed(pathname, frontierAvailable)) {
                    navigate('/t3', {replace: true});
                }
            } else {
                clearSession(session);
                user.setIsAuth(false);
                user.reset?.();
                if (!isPublicRoute) navigate('/notauth', {replace: true});
            }
        } catch (error) {
            if (request !== authRequest.current || !isSessionCurrent(session)) return;
            setAuthError(true);
        } finally {
            if (request === authRequest.current) {
                setIsChecking(false);
                setIsInitialized(true);
            }
        }
    }, [isAuthPath, isPublicInfo, isPublicRoute, navigate, pathname, user, verifyToken, sessionRevision]);

    useEffect(() => {
        checkAuth();
        return () => { authRequest.current += 1; };
    }, [checkAuth]);

    if (authError && !isPublicInfo && !isPlayRoute) {
        return <div className="fantasy-paper p-4 text-center" role="alert">
            <h2>Не удалось подключиться</h2>
            <p>Вход сохранён. Проверьте связь и попробуйте ещё раз.</p>
            <button className="fantasy-btn fantasy-btn-lg" disabled={isChecking} onClick={checkAuth}>
                {isChecking ? 'Подключаемся…' : 'Повторить'}
            </button>
        </div>;
    }

    // Если идёт проверка и мы не на публичном маршруте, показываем лоадер
    if (isChecking && !isAuthPath && pathname !== '/notauth' && !isPublicInfo && !(isPlayRoute && isInitialized)) {
        return <LoadingScreen message="Проверяем вход…" />;
    }

    return (
        <Suspense fallback={<LoadingScreen />}>
            <Routes>
                {gameEnabled && <Route path={GAME_DRAFT_ROUTE}
                    element={<GameDraft showCharacterLinks={user.IsAuth && !user.PolygonOnly} />} />}
                {/* Публичные роуты */}
                {publicRoutes.map(({ path, name }) => {                    
                    let Component;
                    switch (name) {
                        case 'Help':
                            Component = Help;
                            break;
                        case 'Auth': 
                            Component = AuthCallback;
                            break;
                        case 'NotAuth': 
                            Component = Login; 
                            break;
                        case 'TermsAndPrivacy': 
                            Component = TermsAndPrivacyPage; 
                            break;
                        default: 
                            return null;
                    }
                    
                    return <Route key={path} path={path} element={<Component />} />;
                })}
                
                {/* Роут для редиректа старых /api/auth ссылок */}
                <Route path="/api/auth/:id/:token" element={<LegacyAuthRedirect />} />
                
                {/* Защищенные роуты */}
                {authRoutes.map(({ path, name }) => {                    
                    let Component;
                    switch (name) {
                        case 'T3Builder': Component = T3Builder; break;
                        case 'PlayerEvents': Component = PlayerEvents; break;
                        case 'SignTechniques': Component = SignTechniques; break;
                        case 'Admin': Component = Admin; break;
                        case 'Prepare': Component = Prepare; break;
                        case 'Character': Component = Character; break;
                        case 'Inventory': Component = Inventory; break;
                        case 'ItemPage': Component = ItemPage; break;
                        case 'Rating': Component = Rating; break;
                        case 'Trade': Component = Trade; break;
                        case 'PlayerShops': Component = PlayerShops; break;
                        case 'Map': Component = Map; break;
                        case 'Donation': Component = Donation; break;
                        case 'Guild': Component = Guild; break;
                        default: 
                            return null;
                    }
                    
                    return (
                        <Route 
                            key={path} 
                            path={path} 
                            element={
                                <ProtectedRoute user={user} pathname={pathname} loading={isChecking && !isInitialized}>
                                    <Component key={user.user?.id} />
                                </ProtectedRoute>
                            } 
                        />
                    );
                })}
                
                <Route path="/" element={
                    user.IsAuth ?
                        <Navigate to="/inventory" replace /> :
                        <Navigate to="/notauth" replace />
                } />

                <Route path="*" element={
                    user.IsAuth ? 
                        <Navigate to="/inventory" replace /> : 
                        <Navigate to="/notauth" replace /> // было /login
                } />
            </Routes>
        </Suspense>
    );
});

export default AppRouter;
