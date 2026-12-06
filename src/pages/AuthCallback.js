import React, { useEffect, useContext } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Spinner } from 'react-bootstrap';
import { Context } from "../index";
import { INVENTORY_ROUTE, NOT_AUTH_ROUTE, SERVER_APP_API_URL } from "../utils/constants";

const AuthCallback = () => {
    const { id, token } = useParams();
    const navigate = useNavigate();
    const { user } = useContext(Context);

    useEffect(() => {
        const showError = loginError => navigate(NOT_AUTH_ROUTE, { replace: true, state: { loginError } });
        const requestNewLink = () => showError(
            'Ссылка недействительна или устарела. Запросите новую командой «Приложение».'
        );
        const retryLink = () => showError(
            'Не удалось проверить ссылку. Проверьте соединение и откройте ссылку из бота ещё раз.'
        );
        const authenticate = async () => {
            if (!id || !token) {
                requestNewLink();
                return;
            }

            try {
                const response = await fetch(`${SERVER_APP_API_URL}/login`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        player_id: parseInt(id),
                        token: token,
                    }),
                });
                
                if (response.status === 200) {
                    const data = await response.json();
                    
                    if (data.access_token) {
                        localStorage.setItem('id', id);
                        localStorage.setItem('token', token);
                        localStorage.setItem('access_token', data.access_token);
                        localStorage.setItem('token_timestamp', Date.now().toString());
                        
                        user.setIsAuth(true);
                        user.setUser(parseInt(id));

                        navigate(INVENTORY_ROUTE, { replace: true });
                    } else {
                        requestNewLink();
                    }
                } else if (response.status >= 500) {
                    retryLink();
                } else {
                    requestNewLink();
                }
            } catch {
                retryLink();
            }
        };

        authenticate();
    }, [id, token, navigate, user]);

    return (
        <div className="app-loading" role="status" aria-live="polite">
            <div className="app-loading__emblem" aria-hidden="true">A</div>
            <Spinner animation="border" className="app-loading__spinner" />
            <p>Проверяем ссылку из бота…</p>
        </div>
    );
};

export default AuthCallback;
