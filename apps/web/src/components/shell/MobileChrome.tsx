import { ExternalLink, Tag } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { NAV_ITEMS, NOCODB_URL } from './navItems';

export function MobileHeader() {
  return (
    <header className="md:hidden sticky top-0 z-20 bg-slate-900 text-white px-4 py-3 flex items-center justify-between shadow-sm">
      <div className="flex items-center gap-2">
        <Tag className="w-4 h-4 text-emerald-400" />
        <span className="font-semibold text-sm">Resale Operator</span>
      </div>
      <a
        href={NOCODB_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-xs text-slate-300 bg-slate-800 px-2.5 py-1 rounded-md"
      >
        NocoDB <ExternalLink className="w-3 h-3" />
      </a>
    </header>
  );
}

export function BottomNav() {
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 grid grid-cols-5">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center py-2.5 text-[11px] font-medium ${
              isActive ? 'text-emerald-600' : 'text-slate-500'
            }`
          }
        >
          <Icon className="w-5 h-5 mb-0.5" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
