import { lazy, Suspense } from 'react';
import { Link, Route, Routes } from 'react-router';
import Layout from './components/Layout';
import { PageLoader, Empty } from './components/ui';
import { RequireAuth, useAuth } from './lib/auth';
import { t } from './lib/i18n';
import Home from './pages/Home';
import Catalog from './pages/Catalog';
import CourseDetail from './pages/CourseDetail';
import { Login, Register } from './pages/Auth';

// Code-split everything that is not on the first visit
const Learn = lazy(() => import('./pages/Learn'));
const MyLearning = lazy(() => import('./pages/MyLearning'));
const Redeem = lazy(() => import('./pages/Redeem'));
const Account = lazy(() => import('./pages/Account'));
const PaymentReturn = lazy(() => import('./pages/Payment').then((m) => ({ default: m.PaymentReturn })));
const PaymentMock = lazy(() => import('./pages/Payment').then((m) => ({ default: m.PaymentMock })));
const StudioLayout = lazy(() => import('./pages/studio/StudioLayout'));
const Dashboard = lazy(() => import('./pages/studio/Dashboard'));
const StudioCourses = lazy(() => import('./pages/studio/Courses'));
const CourseEditor = lazy(() => import('./pages/studio/CourseEditor'));
const Users = lazy(() => import('./pages/studio/Users'));
const Codes = lazy(() => import('./pages/studio/Codes'));
const Payments = lazy(() => import('./pages/studio/Payments'));
const Settings = lazy(() => import('./pages/studio/Settings').then((m) => ({ default: m.Settings })));
const Audit = lazy(() => import('./pages/studio/Settings').then((m) => ({ default: m.Audit })));

function StudioHome() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Dashboard /> : <StudioCourses />;
}

const admin = (el) => <RequireAuth roles={['admin']}>{el}</RequireAuth>;

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="courses" element={<Catalog />} />
          <Route path="courses/:slug" element={<CourseDetail />} />
          <Route path="learn/:slug/:lessonId?" element={<Learn />} />
          <Route path="redeem" element={<Redeem />} />
          <Route path="my-courses" element={<RequireAuth><MyLearning /></RequireAuth>} />
          <Route path="account" element={<RequireAuth><Account /></RequireAuth>} />
          <Route path="payment/return" element={<RequireAuth><PaymentReturn /></RequireAuth>} />
          <Route path="payment/mock" element={<RequireAuth><PaymentMock /></RequireAuth>} />
          <Route path="*" element={<Empty title={t('Page not found')}><Link className="btn" to="/">{t('Go home')}</Link></Empty>} />
        </Route>
        <Route element={<Layout footer={false} />}>
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="studio" element={<RequireAuth roles={['admin', 'employee']}><StudioLayout /></RequireAuth>}>
            <Route index element={<StudioHome />} />
            <Route path="courses" element={<StudioCourses />} />
            <Route path="courses/:id" element={<CourseEditor />} />
            <Route path="users" element={admin(<Users />)} />
            <Route path="codes" element={admin(<Codes />)} />
            <Route path="payments" element={admin(<Payments />)} />
            <Route path="settings" element={admin(<Settings />)} />
            <Route path="audit" element={admin(<Audit />)} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
