import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AdminPage } from '@/pages/AdminPage';
import { LoginPage } from '@/pages/LoginPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { SignupPage } from '@/pages/SignupPage';
import { useAuthStore } from '@/store/auth.store';

function renderWithRouter(ui: React.ReactElement, initialEntries = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Phase 1 Client Auth & Protected Routes', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ user: null, token: null, isHydrating: false });
    vi.restoreAllMocks();
  });

  it('validates login form fields before submission', async () => {
    const user = userEvent.setup();
    renderWithRouter(<LoginPage />);

    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/please provide a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
  });

  it('validates signup password strength before submission', async () => {
    const user = userEvent.setup();
    renderWithRouter(<SignupPage />);

    await user.type(screen.getByLabelText(/full name/i), 'Test Fan');
    await user.type(screen.getByLabelText(/email/i), 'fan@example.com');
    await user.type(screen.getByLabelText(/password/i), 'abc');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/password must be at least 8 characters/i)).toBeInTheDocument();
  });

  it('redirects unauthenticated users from protected route to /login', () => {
    renderWithRouter(
      <Routes>
        <Route path="/login" element={<div>Login Screen</div>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
      </Routes>,
      ['/profile']
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('blocks fan users from admin-only routes', () => {
    useAuthStore.setState({
      token: 'fake-token',
      user: { id: 'u1', name: 'Fan', email: 'fan@example.com', role: 'fan' },
      isHydrating: false,
    });

    renderWithRouter(
      <Routes>
        <Route path="/" element={<div>Home Screen</div>} />
        <Route element={<ProtectedRoute requiredRole="admin" />}>
          <Route path="/admin" element={<AdminPage />} />
        </Route>
      </Routes>,
      ['/admin']
    );

    expect(screen.getByText('Home Screen')).toBeInTheDocument();
  });

  it('allows admin users into admin-only routes', () => {
    useAuthStore.setState({
      token: 'fake-token',
      user: { id: 'a1', name: 'Admin', email: 'admin@example.com', role: 'admin' },
      isHydrating: false,
    });

    renderWithRouter(
      <Routes>
        <Route element={<ProtectedRoute requiredRole="admin" />}>
          <Route path="/admin" element={<AdminPage />} />
        </Route>
      </Routes>,
      ['/admin']
    );

    expect(screen.getByText('Admin Console')).toBeInTheDocument();
  });
});
