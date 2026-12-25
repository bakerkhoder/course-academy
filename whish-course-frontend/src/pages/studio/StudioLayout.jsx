import { NavLink, Outlet } from 'react-router';
import { BarChart3, BookOpen, CreditCard, Settings, Ticket, Users, ScrollText } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { t } from '../../lib/i18n';

export default function StudioLayout() {
  const { isAdmin } = useAuth();
  return (
    <div className="studio">
      <aside className="studio-side">
        <div className="group">{t('Content')}</div>
        {isAdmin && <NavLink to="/studio" end><BarChart3 size={18} /> {t('Dashboard')}</NavLink>}
        <NavLink to={isAdmin ? '/studio/courses' : '/studio'} end={!isAdmin}><BookOpen size={18} /> {t('Courses')}</NavLink>
        {isAdmin && (
          <>
            <div className="group">{t('Sales')}</div>
            <NavLink to="/studio/codes"><Ticket size={18} /> {t('Access codes')}</NavLink>
            <NavLink to="/studio/payments"><CreditCard size={18} /> {t('Payments')}</NavLink>
            <div className="group">{t('People')}</div>
            <NavLink to="/studio/users"><Users size={18} /> {t('Users')}</NavLink>
            <div className="group">{t('System')}</div>
            <NavLink to="/studio/settings"><Settings size={18} /> {t('Settings')}</NavLink>
            <NavLink to="/studio/audit"><ScrollText size={18} /> {t('Activity log')}</NavLink>
          </>
        )}
      </aside>
      <div className="studio-main"><Outlet /></div>
    </div>
  );
}
