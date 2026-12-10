import {render, screen} from '@testing-library/react';
import App from './App';

jest.mock('./components/NavBar', () => () => <nav aria-label="Разделы">Адалиа</nav>);
jest.mock('./components/AppRouter', () => () => <main>Содержимое маршрута</main>);
jest.mock('./components/Footer', () => () => <footer>Помощь</footer>);

test('renders the application shell around its route content', () => {
  const {container} = render(<App/>);
  expect(screen.getByRole('navigation', {name: 'Разделы'})).toBeInTheDocument();
  expect(screen.getByRole('main')).toHaveTextContent('Содержимое маршрута');
  expect(screen.getByRole('contentinfo')).toHaveTextContent('Помощь');
  expect(container.querySelector('.app-container')).toHaveStyle('--app-background-image: url(background.webp)');
});
