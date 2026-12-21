import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Home,
  LogOut,
  MessageSquare,
  Radio,
  Shield,
  Sparkles,
  Trophy,
  User,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth.store';

const navItems = [
  { to: '/', label: 'Match Centre', icon: Home, end: true },
  { to: '/predictions', label: 'Predictions', icon: Trophy },
  { to: '/chat', label: 'Fan Chat', icon: MessageSquare },
  { to: '/ask-ai', label: 'Ask Match AI', icon: Sparkles },
  { to: '/profile', label: 'Profile', icon: User },
];

export function AppShell() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100 pb-20 md:pb-0">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-navy-900/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-pitch-500/15 ring-1 ring-pitch-500/40">
                <Radio className="h-5 w-5 text-live-400" />
              </div>
              <div>
                <span className="text-base font-bold tracking-tight text-white">
                  Krikbuzz Live
                </span>
                <span className="ml-2 hidden rounded bg-live-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-live-400 sm:inline-block">
                  Match Centre
                </span>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <>
                <div className="hidden items-center gap-2 sm:flex">
                  <span className="text-sm font-medium text-slate-200">{user.name}</span>
                  <Badge variant={user.role === 'admin' ? 'admin' : 'live'}>
                    {user.role.toUpperCase()}
                  </Badge>
                </div>
                {user.role === 'admin' && (
                  <Link to="/admin">
                    <Button variant="outline" size="sm">
                      <Shield className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Admin</span>
                    </Button>
                  </Link>
                )}
                <Button variant="ghost" size="sm" onClick={handleLogout} aria-label="Sign out">
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link to="/signup">
                  <Button size="sm">Sign up</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6 sm:px-6">
        {/* Desktop Sidebar */}
        <aside className="hidden w-56 shrink-0 md:block">
          <nav aria-label="Primary navigation" className="sticky top-24 space-y-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-pitch-500/15 text-live-400 ring-1 ring-pitch-500/30'
                      : 'text-slate-400 hover:bg-navy-900 hover:text-slate-100'
                  )
                }
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            ))}

            {user?.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                      : 'text-slate-400 hover:bg-navy-900 hover:text-slate-100'
                  )
                }
              >
                <Shield className="h-4 w-4" />
                Admin Console
              </NavLink>
            )}

            <div className="mt-6 rounded-xl border border-slate-800 bg-navy-900/70 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-live-400">
                <Activity className="h-3.5 w-3.5" />
                <span>PHASE 1 FOUNDATION</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Auth, RBAC, and dashboard shell active. Live match engine arrives in Phase 2.
              </p>
            </div>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-navy-900/95 backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-5">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium',
                  isActive ? 'text-live-400' : 'text-slate-400'
                )
              }
            >
              <item.icon className="h-4 w-4" />
              <span className="truncate">{item.label.split(' ')[0]}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
