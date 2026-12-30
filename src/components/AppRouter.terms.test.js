import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Context } from '../index';
import UserStore from '../store/UserStore';
import apiClient from '../http/apiClient';
import AppRouter from './AppRouter';
import Footer from './Footer';

jest.mock('../index', () => ({ Context: require('react').createContext(null) }));
jest.mock('../http/apiClient', () => ({ get: jest.fn() }));
jest.mock('../pages/NotAuth', () => () => <p>Login fixture</p>);
jest.mock('../pages/AuthCallback', () => () => <p>Auth fixture</p>);

afterEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
});

test.each(['guest', 'offline', 'polygon'])('the agreement and appeal contacts are available from the footer (%s)', async mode => {
  if (mode !== 'guest') {
    localStorage.setItem('access_token', 'fixture');
    localStorage.setItem('id', '71');
  }
  if (mode === 'offline') apiClient.get.mockRejectedValue(new Error('offline'));
  if (mode === 'polygon') apiClient.get.mockResolvedValue({ data: { player_id: 71, polygon_only: true } });

  render(<Context.Provider value={{ user: new UserStore() }}>
    <MemoryRouter initialEntries={['/notauth']}>
      <AppRouter />
      <Footer />
    </MemoryRouter>
  </Context.Provider>);
  fireEvent.click(screen.getByRole('link', { name: /Пользовательское соглашение/ }));
  expect(await screen.findByText(/временно заблокировать доступ к Боту/)).toBeInTheDocument();
  expect(screen.getByText(/запрещено оскорблять игроков/).textContent).toMatch(/администраторов и модераторов\.$/);
  expect(screen.getByText(/после принятия пользователем этой редакции/)).toBeInTheDocument();
  expect(screen.getByText(/По вопросам работы Бота/).textContent).toContain('во ВКонтакте или в Telegram.');
  expect(screen.getByText(/обжаловать решение/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'ВКонтакте' })).toHaveAttribute('href', 'https://vk.com/club232348915');
  expect(screen.getByRole('link', { name: 'Telegram' })).toHaveAttribute('href', 'https://t.me/tech_help_Adalia');
  fireEvent.click(screen.getByRole('tab', { name: 'Политика конфиденциальности' }));
  expect(screen.getByRole('tabpanel', { name: 'Политика конфиденциальности' })).toBeVisible();
});
