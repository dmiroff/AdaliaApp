import React, { useContext, Suspense, useCallback, useEffect, useState } from "react";
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { Context } from "../index";
import { authRoutes, publicRoutes } from "../routes";
import { observer } from "mobx-react-lite";
import { Spinner } from "react-bootstrap";
import Login from '../pages/NotAuth';
import apiClient from '../http/apiClient';
import AuthCallback from '../pages/AuthCallback';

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
const polygonRouteAllowed = (path, frontier) =>
    ['/t3', '/play-draft', '/help'].includes(path) || (frontier && path === '/map');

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

const AppRouter = observer(() => {
    const { user } = useContext(Context);
    const location = useLocation();
    const navigate = useNavigate();
    const [isChecking, setIsChecking] = useState(true);
    const [isInitialized, setIsInitialized] = useState(false);
    const [authError, setAuthError] = useState(false);

    const clearAuthData = useCallback(() => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('id');
        localStorage.removeItem('token');
        localStorage.removeItem('token_timestamp');
    }, []);

    const verifyToken = useCallback(async (accessToken) => {
        try {
            const response = await apiClient.get('/verify');
            return { valid: true, data: response.data };
        } catch (error) {
            return { valid: false, connectionError: ![401, 403].includes(error.response?.status) };
        }
    }, []);

    const checkAuth = useCallback(async () => {
        setIsChecking(true);
        setAuthError(false);
        
        try {
            const isAuthPath = location.pathname.startsWith('/auth/') ||
                               location.pathname.startsWith('/api/auth/');
            
            if (isAuthPath || location.pathname === '/help') {
                setIsChecking(false);
                setIsInitialized(true);
                return;
            }
            
            const accessToken = localStorage.getItem('access_token');
            const userId = localStorage.getItem('id');
            
            if (!accessToken || !userId) {
                user.setIsAuth(false);
                
                // Публичные маршруты: теперь включаем /notauth вместо /login
                const isPublicRoute = location.pathname === '/notauth' ||
                                     location.pathname === '/auth' ||
                                     location.pathname === '/terms-and-privacy' ||
                                     location.pathname === '/';
                
                if (!isPublicRoute) {
                    navigate('/notauth');
                }
                
                setIsChecking(false);
                setIsInitialized(true);
                return;
            }
            
            const verifyResult = await verifyToken(accessToken);
            
            if (verifyResult.connectionError) {
                setAuthError(true);
                return;
            }
            if (verifyResult.valid) {
                const polygonOnly = verifyResult.data?.polygon_only === true;
                const frontierAvailable = verifyResult.data?.frontier_access === true;
                user.setPolygonOnly?.(polygonOnly);
                user.setFrontierAccess?.(frontierAvailable, verifyResult.data?.frontier_admin === true);
                if (!polygonOnly && window.location.hostname === 'test.adaliagame.ru' && sessionStorage.getItem('navyi_return') === '1') {
                    sessionStorage.removeItem('navyi_return');
                    window.location.assign('/navyi/');
                    return;
                }
                user.setIsAuth(true);
                user.setUser(parseInt(userId));
                if (polygonOnly && !polygonRouteAllowed(location.pathname, frontierAvailable)) {
                    navigate('/t3', {replace: true});
                }
            } else {
                clearAuthData();
                user.setIsAuth(false);
                navigate('/notauth'); // было /login
            }
        } catch (error) {
            user.setIsAuth(false);
            
            if (location.pathname !== '/notauth' && 
                !location.pathname.startsWith('/auth/')) {
                navigate('/notauth');
            }
        } finally {
            setIsChecking(false);
            setIsInitialized(true);
        }
    }, [clearAuthData, location.pathname, navigate, user, verifyToken]);

    useEffect(() => {
        checkAuth();
    }, [checkAuth]);

    const ProtectedRoute = ({ children }) => {
        if (user.PolygonOnly && !polygonRouteAllowed(location.pathname, user.FrontierAvailable)) {
            return <Navigate to="/t3" replace />;
        }
        if (isChecking && !isInitialized) {
            return <LoadingScreen message="Проверяем вход…" />;
        }
        
        if (!user.IsAuth) {
            return <Navigate to="/notauth" replace />;
        }

        return children;
    };

    if (authError && location.pathname !== '/help') {
        return <div className="fantasy-paper p-4 text-center" role="alert">
            <h2>Не удалось подключиться</h2>
            <p>Вход сохранён. Проверьте связь и попробуйте ещё раз.</p>
            <button className="fantasy-btn fantasy-btn-lg" disabled={isChecking} onClick={checkAuth}>
                {isChecking ? 'Подключаемся…' : 'Повторить'}
            </button>
        </div>;
    }

    // Если идёт проверка и мы не на публичном маршруте, показываем лоадер
    if (isChecking && !location.pathname.startsWith('/auth/') && location.pathname !== '/notauth' && location.pathname !== '/help') {
        return <LoadingScreen message="Проверяем вход…" />;
    }

    return (
        <Suspense fallback={<LoadingScreen />}>
            <Routes>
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
                                <ProtectedRoute>
                                    <Component />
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
