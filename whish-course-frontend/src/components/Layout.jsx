import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { BookOpen, LayoutDashboard, LogOut, Menu, Ticket, User, Play } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { initials } from '../lib/format';
import { SITE_NAME } from '../lib/site';

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label={`${SITE_NAME} home`}>
      <span className="logo-mark"><Play size={16} fill="#fff" color="#fff" /></span>
      {SITE_NAME}
    </Link>
  );
}

function UserMenu() {
  const { user, isStaff, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const nav = useNavigate();
  useEffect(() => {
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  return (
    <div className="menu" ref={ref}>
      <button className="btn ghost" style={{ padding: 4, height: 44 }} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        <span className="avatar">{initials(user.name)}</span>
      </button>
      {open && (
        <div className="menu-pop" role="menu" onClick={() => setOpen(false)}>
          <div className="menu-head">
            <b>{user.name}</b>
            <div className="small faint">{user.email}</div>
          </div>
          <Link to="/my-courses"><BookOpen size={16} /> My learning</Link>
          <Link to="/redeem"><Ticket size={16} /> Redeem a code</Link>
          {isStaff && <Link to="/studio"><LayoutDashboard size={16} /> Studio</Link>}
          <Link to="/account"><User size={16} /> Account</Link>
          <button onClick={() => { nav('/'); logout(); }}><LogOut size={16} /> Sign out</button>
        </div>
      )}
    </div>
  );
}

export function Navbar() {
  const { user, isStaff } = useAuth();
  // The mobile menu belongs to the page it was opened on, so navigating closes it
  const loc = useLocation();
  const [openOn, setOpenOn] = useState(null);
  const open = openOn === loc.pathname;
  const setOpen = (fn) => setOpenOn(fn(open) ? loc.pathname : null);
  return (
    <header className="nav">
      <div className="container">
        <Logo />
        <nav className={`nav-links ${open ? 'open' : ''}`}>
          <NavLink to="/courses">Courses</NavLink>
          {user && <NavLink to="/my-courses">My learning</NavLink>}
          <NavLink to="/redeem">Redeem code</NavLink>
          {isStaff && <NavLink to="/studio">Studio</NavLink>}
        </nav>
        <div className="nav-right">
          {user ? (
            <UserMenu />
          ) : (
            <>
              <Link className="btn ghost sm" to="/login">Sign in</Link>
              <Link className="btn primary sm" to="/register">Get started</Link>
            </>
          )}
          <button className="btn ghost icon-btn burger" aria-label="Menu" onClick={() => setOpen((o) => !o)}><Menu size={20} /></button>
        </div>
      </div>
    </header>
  );
}

export default function Layout({ footer = true }) {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      <Navbar />
      <main><Outlet /></main>
      {footer && (
        <footer className="footer">
          <div className="container row spread wrap">
            <span>© {new Date().getFullYear()} {SITE_NAME}. All rights reserved.</span>
            <span className="row"><Link to="/courses">Courses</Link><Link to="/redeem">Redeem a code</Link></span>
          </div>
        </footer>
      )}
    </>
  );
}
