import '@testing-library/jest-dom'
import { vi } from 'vitest'
import React from 'react'

// Mock Supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resetPasswordForEmail: vi.fn(),
      updateUser: vi.fn(),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      neq: vi.fn().mockReturnThis(),
      gt: vi.fn().mockReturnThis(),
      gte: vi.fn().mockReturnThis(),
      lt: vi.fn().mockReturnThis(),
      lte: vi.fn().mockReturnThis(),
      like: vi.fn().mockReturnThis(),
      ilike: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      single: vi.fn(),
      then: vi.fn(),
    })),
    rpc: vi.fn(),
  },
}))

// Mock react-router-dom
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    useLocation: () => ({ pathname: '/', state: null }),
    NavLink: ({ children, to, ...props }: any) => React.createElement('a', { href: to, ...props }, children),
  }
})

// Mock lucide-react icons
vi.mock('lucide-react', () => {
  const icons = [
    'LayoutDashboard', 'Users', 'UserPlus', 'FileText', 'DollarSign',
    'BarChart3', 'Settings', 'Menu', 'X', 'LogOut', 'ChevronDown',
    'Search', 'Edit', 'Eye', 'Plus', 'Archive', 'Loader2', 'Trash2',
    'Filter', 'Download', 'Upload', 'Database', 'AlertCircle', 'CheckCircle',
    'Mail', 'Lock', 'EyeOff', 'TrendingUp', 'Clock', 'XCircle',
    'ArrowLeft', 'RefreshCw', 'Shield', 'DollarSign', 'Users', 'FileText'
  ]
  const mockComponents: Record<string, React.FC> = {}
  icons.forEach(name => {
    mockComponents[name] = ({ ...props }: any) => React.createElement('svg', { ...props, 'data-testid': name.toLowerCase() })
  })
  return mockComponents
})

// Global test utilities
globalThis.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}))