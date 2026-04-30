import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the study tracker', async () => {
  render(<App />);
  expect(await screen.findByRole('heading', { name: /i don't get it/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /add topic/i })).toBeInTheDocument();
});
