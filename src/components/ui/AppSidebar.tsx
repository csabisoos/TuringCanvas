import type { ReactElement, ReactNode } from 'react';
import { useAutomataStore } from '../../store/useAutomataStore';

type NavSection = 'dashboard' | 'settings' | 'help';

interface NavItem {
  id: NavSection;
  label: string;
  icon: ReactElement;
  badge?: string;
  shortcut?: string;
}

const NAV_ITEMS: NavItem[] = [
  // Dashboard section
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    ),
  },
  // Settings section
  {
    id: 'settings',
    label: 'Settings',
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
  // Help section
  {
    id: 'help',
    label: 'Help',
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M14.7 6.3a1.5 1.5 0 0 0 0 2.12l-.32.32a1.5 1.5 0 1 1-2.12-2.12l.33-.33a1.5 1.5 0 0 1 2.12 0z" />
        <line x1="17" y1="11" x2="21" y2="15" />
        <line x1="17" y1="15" x2="21" y2="11" />
      </svg>
    ),
  },
];

export function AppSidebar(): ReactNode {
  const contentView = useAutomataStore((s) => s.contentView);
  const setContentView = useAutomataStore((s) => s.setContentView);
  const sidebarCollapsed = useAutomataStore((s) => s.sidebarCollapsed);

  const isActive = (section: NavSection) => contentView === section;

  return (
    <nav
      className={`${sidebarCollapsed ? 'w-16' : 'w-64'} flex-none bg-gray-900 text-gray-300 border-r border-gray-800`}
      aria-label="Main navigation"
    >
      {/* Navigation Sections */}
      <div className="flex flex-col flex-1 space-y-1 px-1 pt-1">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setContentView(item.id);
            }}
            className={`
              flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150
              ${isActive(item.id) ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'}
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-gray-900
            `}
            aria-pressed={isActive(item.id)}
            aria-label={item.label}
          >
            {item.icon}
            {!sidebarCollapsed && <span>{item.label}</span>}
          </button>
        ))}
      </div>
    </nav>
  );
}
