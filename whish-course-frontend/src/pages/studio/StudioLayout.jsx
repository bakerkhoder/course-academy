import { NavLink, Outlet } from 'react-router';
import { BarChart3, BookOpen, CreditCard, Settings, Ticket, Users, ScrollText } from 'lucide-react';
import { useAuth } from '../../lib/auth';

export default function StudioLayout() {
  const { isAdmin } = useAuth();
  return (
    <div className="studio">
      <aside className="studio-side">
        <div className="group">Content</div>
        {isAdmin && <NavLink to="/studio" end><BarChart3 size={18} /> Dashboard</NavLink>}
        <NavLink to={isAdmin ? '/studio/courses' : '/studio'} end={!isAdmin}><BookOpen size={18} /> Courses</NavLink>
        {isAdmin && (
          <>
            <div className="group">Sales</div>
            <NavLink to="/studio/codes"><Ticket size={18} /> Access codes</NavLink>
            <NavLink to="/studio/payments"><CreditCard size={18} /> Payments</NavLink>
            <div className="group">People</div>
            <NavLink to="/studio/users"><Users size={18} /> Users</NavLink>
            <div className="group">System</div>
            <NavLink to="/studio/settings"><Settings size={18} /> Settings</NavLink>
            <NavLink to="/studio/audit"><ScrollText size={18} /> Activity log</NavLink>
          </>
        )}
      </aside>
      <div className="studio-main"><Outlet /></div>
    </div>
  );
}
