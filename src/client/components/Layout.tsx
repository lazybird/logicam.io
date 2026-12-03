import React, { useState } from 'react';
import {
  Truck,
  Building2,
  Users,
  LogOut,
  ChevronDown,
  PlusCircle,
  Menu,
  X,
  Radio,
  Layers,
} from 'lucide-react';
import { useAuth, useTeamPolicy } from '../context/AuthContext';

export type NavTab = 'fleet' | 'super-admin-orgs' | 'admin';

interface LayoutProps {
  currentTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  onOpenCouplingModal: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  currentTab,
  onNavigate,
  onOpenCouplingModal,
  children,
}) => {
  const { user, currentOrg, organizations, switchOrganization, logout } = useAuth();
  const { can } = useTeamPolicy();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isOrgAdmin = user?.role === 'ORG_ADMIN';

  const handleOrgChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const orgId = e.target.value;
    if (!orgId || orgId === currentOrg?.id) return;
    setSwitching(true);
    try {
      await switchOrganization(orgId);
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b1326] text-slate-100 flex flex-col font-sans">
      {/* TopNavBar */}
      <header className="fixed top-0 left-0 w-full z-50 flex justify-between items-center px-4 md:px-6 h-16 bg-[#0b1326]/95 backdrop-blur border-b border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            className="lg:hidden text-slate-400 hover:text-slate-100 p-1.5 rounded-lg hover:bg-slate-800/70 transition-colors shrink-0"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Fermer le menu de navigation' : 'Ouvrir le menu de navigation'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            className="flex items-center gap-2.5 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff8c00] rounded-lg px-1 py-0.5"
            onClick={() => onNavigate('fleet')}
          >
            <span className="w-2.5 h-2.5 rounded-sm bg-[#ff8c00]"></span>
            <span className="font-sans text-lg font-bold tracking-tight text-slate-100">
              LogiCam<span className="text-[#ffb77d]">.io</span>
            </span>
          </button>

          {/* Sélecteur de société pour le Super Admin */}
          {isSuperAdmin && organizations.length > 0 && (
            <div className="relative flex items-center ml-1 border-l border-slate-800 pl-2 sm:pl-3 min-w-0">
              <div className="relative min-w-0">
                <select
                  value={currentOrg?.id || ''}
                  onChange={handleOrgChange}
                  disabled={switching}
                  aria-label="Changer de société"
                  className="bg-slate-900/80 border border-slate-700/80 rounded-lg text-slate-200 text-xs font-sans font-medium py-1.5 pl-2.5 pr-7 max-w-[110px] sm:max-w-[180px] md:max-w-[220px] focus:outline-none focus:border-[#ff8c00] transition-colors appearance-none cursor-pointer truncate"
                >
                  {organizations.map((org) => (
                    <option key={org.id} value={org.id} className="bg-slate-900 text-slate-100">
                      {org.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400" />
              </div>
            </div>
          )}
        </div>

        {/* Contrôles droits */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Profil / Nom de l'utilisateur */}
          <div className="hidden sm:flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-semibold text-[#ffb77d] shrink-0">
              {user?.firstName?.[0] || 'U'}
            </div>
            <div className="hidden md:flex flex-col text-left">
              <span className="text-xs font-medium text-slate-200 truncate max-w-[130px]">
                {user?.firstName} {user?.lastName}
              </span>
              <span className="text-[11px] text-slate-400">
                {isSuperAdmin ? 'Super Admin' : isOrgAdmin ? 'Administrateur' : user?.team?.name || 'Agent terrain'}
              </span>
            </div>
          </div>

          {/* Déconnexion */}
          <button
            type="button"
            onClick={logout}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-red-400 transition-colors shrink-0"
            title="Se déconnecter"
            aria-label="Se déconnecter de votre compte"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* SideNavBar Desktop */}
      <aside className="hidden lg:flex flex-col h-screen fixed left-0 top-0 border-r border-slate-800 bg-[#0f172a] w-60 pt-16 z-40">
        {/* Info Société */}
        <div className="p-4 border-b border-slate-800/80 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#ff8c00]/15 border border-[#ff8c00]/30 flex items-center justify-center text-[#ffb77d] font-semibold text-base shrink-0">
            {currentOrg?.name?.[0] || 'L'}
          </div>
          <div className="flex-1 overflow-hidden">
            <div className="text-sm font-semibold text-slate-100 truncate">
              {currentOrg?.name || 'LogiCam Flotte'}
            </div>
            <div className="text-xs text-slate-400 truncate">
              {user?.team?.name || (isSuperAdmin ? 'Gestion centrale' : 'Opérations')}
            </div>
          </div>
        </div>

        {/* Liens de Navigation */}
        <nav className="flex-1 overflow-y-auto py-4 flex flex-col gap-1 px-3">
          {/* État de la flotte */}
          <button
            type="button"
            onClick={() => onNavigate('fleet')}
            className={`w-full text-left text-sm px-3 py-2.5 rounded-lg flex items-center gap-3 transition-colors ${
              currentTab === 'fleet'
                ? 'bg-[#ff8c00]/15 text-[#ffb77d] font-semibold'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
            }`}
          >
            <Truck className="w-4 h-4 shrink-0" />
            <span>État de la flotte</span>
          </button>

          {/* Organisations (Super Admin) */}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('super-admin-orgs')}
              className={`w-full text-left text-sm px-3 py-2.5 rounded-lg flex items-center gap-3 transition-colors ${
                currentTab === 'super-admin-orgs'
                  ? 'bg-indigo-500/15 text-indigo-300 font-semibold'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              <span>Organisations</span>
            </button>
          )}

          {/* Administration d'organisation */}
          {(isSuperAdmin || isOrgAdmin || can('members:read')) && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`w-full text-left text-sm px-3 py-2.5 rounded-lg flex items-center gap-3 transition-colors ${
                currentTab === 'admin'
                  ? 'bg-slate-800 text-slate-100 font-semibold'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Équipe & accès</span>
            </button>
          )}
        </nav>

        {/* Pied de sidebar */}
        <div className="border-t border-slate-800/80 p-3 text-center">
          <span className="text-[11px] text-slate-500">
            LogiCam.io · Gestion de flotte
          </span>
        </div>
      </aside>

      {/* Menu mobile déroulant */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-xs pt-16" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="w-64 bg-[#0f172a] h-full p-4 flex flex-col gap-1.5 border-r border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-sm text-slate-100 font-semibold px-2 pb-3 mb-2 border-b border-slate-800 truncate">
              {currentOrg?.name}
            </div>

            <button
              type="button"
              onClick={() => {
                onNavigate('fleet');
                setMobileMenuOpen(false);
              }}
              className={`w-full text-left text-sm px-3 py-2.5 rounded-lg flex items-center gap-3 ${
                currentTab === 'fleet' ? 'bg-[#ff8c00]/15 text-[#ffb77d] font-semibold' : 'text-slate-400 hover:bg-slate-800/60'
              }`}
            >
              <Truck className="w-4 h-4" />
              <span>État de la flotte</span>
            </button>

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  onNavigate('super-admin-orgs');
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left text-sm px-3 py-2.5 rounded-lg flex items-center gap-3 ${
                  currentTab === 'super-admin-orgs'
                    ? 'bg-indigo-500/15 text-indigo-300 font-semibold'
                    : 'text-slate-400 hover:bg-slate-800/60'
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span>Organisations</span>
              </button>
            )}

            {(isSuperAdmin || isOrgAdmin || can('members:read')) && (
              <button
                type="button"
                onClick={() => {
                  onNavigate('admin');
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left text-sm px-3 py-2.5 rounded-lg flex items-center gap-3 ${
                  currentTab === 'admin'
                    ? 'bg-slate-800 text-slate-100 font-semibold'
                    : 'text-slate-400 hover:bg-slate-800/60'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Équipe & accès</span>
              </button>
            )}

            {/* Séparateur */}
            <div className="mt-auto pt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="w-full text-left text-sm px-3 py-2.5 rounded-lg flex items-center gap-3 text-slate-400 hover:text-red-400 hover:bg-slate-800/60 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Se déconnecter</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contenu Principal */}
      <main className="flex-1 lg:ml-60 pt-16 flex flex-col min-h-screen bg-[#0b1326]">{children}</main>
    </div>
  );
};
