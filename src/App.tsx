import { useEffect, useSyncExternalStore } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { BottomNav, FeedbackProvider, Loading } from './components/ui'
import { isConfigured } from './lib/firebase'
import { StoreProvider, useAuthUser } from './lib/store'
import { AssetsPage, HoldingForm } from './pages/Assets'
import { Login, Onboarding } from './pages/Auth'
import { BudgetForm, CategoriesPage, FinanceInput, FinancePage } from './pages/Finance'
import { GiftForm, GiftReturnForm, GiftsPage, SenderForm } from './pages/Gifts'
import { HomePage, NotificationsPage } from './pages/Home'
import { ReportsPage } from './pages/Reports'
import {
  AboutPage, BackupPage, ContactPage, GuidePage, NotificationSettings, PasswordPage, ProfilePage, RestorePage, SettingsPage,
} from './pages/Settings'
import { LifeEventForm, ScenarioForm, SimulationPage } from './pages/Simulation'

const watchOnline = (f: () => void) => {
  addEventListener('online', f)
  addEventListener('offline', f)
  return () => { removeEventListener('online', f); removeEventListener('offline', f) }
}

const WITH_NAV = ['/', '/finance', '/assets', '/simulation', '/gifts', '/reports', '/settings']

function Main() {
  const { pathname } = useLocation()
  // 新しい Chrome の scrollTo は Promise を返すため、effect の戻り値にしない
  useEffect(() => { scrollTo(0, 0) }, [pathname])
  return (
    <>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/finance" element={<FinancePage />} />
        <Route path="/finance/input" element={<FinanceInput />} />
        <Route path="/finance/budget" element={<BudgetForm />} />
        <Route path="/finance/categories" element={<CategoriesPage />} />
        <Route path="/assets" element={<AssetsPage />} />
        <Route path="/assets/:id" element={<HoldingForm key="a" kind="assets" />} />
        <Route path="/liabilities/:id" element={<HoldingForm key="l" kind="liabilities" />} />
        <Route path="/simulation" element={<SimulationPage />} />
        <Route path="/simulation/scenario/:id" element={<ScenarioForm />} />
        <Route path="/simulation/event/:id" element={<LifeEventForm />} />
        <Route path="/gifts" element={<GiftsPage />} />
        <Route path="/gifts/sender/:id" element={<SenderForm />} />
        <Route path="/gifts/:id" element={<GiftForm />} />
        <Route path="/gifts/:id/return" element={<GiftReturnForm />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/settings/profile" element={<ProfilePage />} />
        <Route path="/settings/notifications" element={<NotificationSettings />} />
        <Route path="/settings/password" element={<PasswordPage />} />
        <Route path="/settings/backup" element={<BackupPage />} />
        <Route path="/settings/restore" element={<RestorePage />} />
        <Route path="/settings/guide" element={<GuidePage />} />
        <Route path="/settings/contact" element={<ContactPage />} />
        <Route path="/settings/about" element={<AboutPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {WITH_NAV.includes(pathname) && <BottomNav />}
    </>
  )
}

function Gate() {
  const user = useAuthUser()
  if (user === undefined) return <Loading />
  if (user === null) return <Login />
  return (
    <StoreProvider key={user.uid} user={user} loading={<Loading />} onboarding={<Onboarding user={user} />}
      failed={(retry) => (
        <div className="center"><b>データを読み込めませんでした</b><p className="sub">通信状況を確認して、もう一度お試しください。</p>
          <button className="btn" onClick={retry}>再読み込み</button></div>
      )}>
      <Main />
    </StoreProvider>
  )
}

export default function App() {
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine)
  return (
    <div className="app">
      {!online && <div className="offline" role="status">オフラインです。入力内容は接続後に送信されます。</div>}
      <FeedbackProvider>
        {isConfigured ? <Gate /> : (
          <div className="center"><b>Firebase の設定が必要です</b><p className="sub">.env.example を .env.local にコピーし、Firebase コンソールの値を記入してください。</p></div>
        )}
      </FeedbackProvider>
    </div>
  )
}
