import { Layout } from './components/Layout';
import { useApp } from './state/AppContext';
import { Home } from './pages/Home';
import { Account } from './pages/Account';
import { Dashboard } from './pages/Dashboard';
import { Play } from './pages/Play';
import { Analyze } from './pages/Analyze';
import { Accounts } from './pages/Accounts';
import { Puzzles } from './pages/Puzzles';
import { Train } from './pages/Train';
import { Openings } from './pages/Openings';
import { Stats } from './pages/Stats';
import { Settings } from './pages/Settings';
import { Profile } from './pages/Profile';
import { Pricing } from './pages/Pricing';
import { LegalPage } from './pages/Legal';

export default function App() {
  const { page } = useApp();
  return (
    <Layout>
      {page === 'home' && <Home />}
      {page === 'account' && <Account />}
      {page === 'dashboard' && <Dashboard />}
      {page === 'play' && <Play />}
      {page === 'analyze' && <Analyze />}
      {page === 'accounts' && <Accounts />}
      {page === 'puzzles' && <Puzzles />}
      {page === 'train' && <Train />}
      {page === 'openings' && <Openings />}
      {page === 'stats' && <Stats />}
      {page === 'settings' && <Settings />}
      {page === 'profile' && <Profile />}
      {page === 'pricing' && <Pricing />}
      {page === 'privacy' && <LegalPage kind="privacy" />}
      {page === 'terms' && <LegalPage kind="terms" />}
      {page === 'cookies' && <LegalPage kind="cookies" />}
      {page === 'refund' && <LegalPage kind="refund" />}
    </Layout>
  );
}
