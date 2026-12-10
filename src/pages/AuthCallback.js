import React, { useEffect, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Spinner } from 'react-bootstrap';
import { Context } from '../index';
import { INVENTORY_ROUTE, NOT_AUTH_ROUTE } from '../utils/constants';
import PlayerAuthCheck from '../http/PlayerAuthCheck';
import {beginLoginAttempt} from '../http/session';

const AuthCallback = () => {
    const { id, token } = useParams();
    const navigate = useNavigate();
    const { user } = useContext(Context);
    useEffect(() => {
        let active = true;
        const controller = new AbortController();
        const attempt = beginLoginAttempt();
        PlayerAuthCheck(id, token, {signal: controller.signal, attempt}).then(result => {
            if (!active || result.cancelled) return;
            if (result.success) {
                user.setUser(result.playerId);
                user.setIsAuth(true);
                navigate(INVENTORY_ROUTE, {replace: true});
            } else {
                const loginError = result.error === 'INVALID_LINK'
                    ? 'Ссылка недействительна или устарела. Запросите новую командой «Приложение».'
                    : 'Не удалось проверить ссылку. Проверьте соединение и откройте ссылку из бота ещё раз.';
                navigate(NOT_AUTH_ROUTE, {replace: true, state: {loginError}});
            }
        });
        return () => {active = false; controller.abort();};
    }, [id, token, navigate, user]);
    return <div className="app-loading" role="status" aria-live="polite">
        <div className="app-loading__emblem" aria-hidden="true">A</div>
        <Spinner animation="border" className="app-loading__spinner" />
        <p>Проверяем ссылку из бота…</p>
    </div>;
};
export default AuthCallback;
