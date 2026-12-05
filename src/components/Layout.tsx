import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useState } from 'react';
import {
  BarChart3,
  DollarSign,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Students', href: '/students', icon: Users },
  { name: 'Activities', href: '/activities', icon: FileText },
  { name: 'Payments', href: '/payments', icon: DollarSign },
  { name: 'Reports', href: '/reports', icon: BarChart3 },
  { name: 'Settings', href: '/settings', icon: Settings },
];

export function Layout() {
  const { user, profile, signOut } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const displayName = profile?.full_name?.trim() || 'Class Mayor';
  const initial =
    displayName.charAt(0) || user?.email?.charAt(0)?.toUpperCase() || 'U';
  const isDashboard = location.pathname === '/dashboard';

  const handleSignOut = async () => {
    setSidebarOpen(false);
    await signOut();
  };

  return (
    <div className="min-h-screen bg-light-background">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-light-outline-variant bg-light-surface-container-lowest transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Main navigation"
      >
        <div className="flex flex-1 flex-col gap-8 overflow-y-auto p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-light-primary-container text-primary-brand">
                <GraduationCap className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-headline text-lg font-bold leading-none text-light-on-surface">
                  ClassPay
                </p>
                <p className="mt-1 truncate font-body text-[11px] font-semibold text-light-on-surface-variant">
                  Class Payment Tracker
                </p>
              </div>
            </div>
            <button
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-light-on-surface-variant hover:bg-light-surface-container-low lg:hidden"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Main">
            {navigation.map((item) => (
              <NavLink
                key={item.name}
                to={item.href}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-light-primary-container text-light-primary'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                  }`
                }
                onClick={() => setSidebarOpen(false)}
              >
                <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {item.name}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="border-t border-light-outline-variant bg-light-surface-container-low/40 p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-success font-label text-xs font-semibold text-on-success">
              {initial.toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-label text-sm font-semibold text-light-on-surface">
                {displayName}
              </p>
              <p className="truncate font-body text-[11px] text-light-on-surface-variant">
                {user?.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-3 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 font-label text-xs font-semibold text-light-on-surface-variant transition-colors hover:bg-light-error-container/40 hover:text-light-error"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 border-b border-light-outline-variant bg-light-surface-container-lowest lg:hidden">
          <div className="flex h-16 items-center justify-between px-4">
            <button
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-light-on-surface-variant hover:bg-light-surface-container-low"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              aria-expanded={sidebarOpen}
              aria-controls="sidebar"
            >
              <Menu className="h-6 w-6" />
            </button>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-light-primary-container text-primary-brand">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="font-headline text-lg font-bold text-light-on-surface">
                ClassPay
              </span>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-success font-label text-xs font-semibold text-on-success">
              {initial.toUpperCase()}
            </div>
          </div>
        </header>

        <main className={isDashboard ? 'min-w-0' : 'p-4 lg:p-6'}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
