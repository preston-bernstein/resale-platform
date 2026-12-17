import { ExternalLink, Tag } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { NAV_ITEMS, NOCODB_URL } from './navItems';

interface SidebarProps {
  urgentCount: number;
  openOffers: number;
}

export function Sidebar({ urgentCount, openOffers }: SidebarProps) {
  return (
    <aside className="hidden md:flex md:w-60 md:flex-col bg-slate-900 text-slate-100 p-4 gap-6 shrink-0">
      <Brand />
      <SidebarNav urgentCount={urgentCount} openOffers={openOffers} />
      <div className="mt-auto pt-4 border-t border-slate-800">
        <a
          href={NOCODB_URL}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between px-3 py-2 rounded-lg text-xs text-slate-300 hover:bg-slate-800 transition"
        >
          <span>Open NocoDB Inventory</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </aside>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-2 pt-1">
      <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center text-slate-950">
        <Tag className="w-4 h-4" />
      </div>
      <div>
        <div className="font-semibold text-sm leading-tight">Resale Operator</div>
        <div className="text-xs text-slate-400">Homelab Companion</div>
      </div>
    </div>
  );
}

function SidebarNav({ urgentCount, openOffers }: SidebarProps) {
  return (
    <nav className="flex flex-col gap-1">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition ${
              isActive
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`
          }
        >
          <span className="flex items-center gap-2.5">
            <Icon className="w-4 h-4" />
            {label}
          </span>
          {to === '/' && urgentCount > 0 && (
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-rose-500 text-white">
              {urgentCount}
            </span>
          )}
          {to === '/offers' && openOffers > 0 && (
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-500 text-slate-950">
              {openOffers}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
