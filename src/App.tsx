import { HashRouter, Routes, Route } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import DashboardOverview from '@/pages/DashboardOverview';
import MitarbeiterPage from '@/pages/MitarbeiterPage';
import WerkzeugePage from '@/pages/WerkzeugePage';
import WerkzeugausgabePage from '@/pages/WerkzeugausgabePage';

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<DashboardOverview />} />
          <Route path="mitarbeiter" element={<MitarbeiterPage />} />
          <Route path="werkzeuge" element={<WerkzeugePage />} />
          <Route path="werkzeugausgabe" element={<WerkzeugausgabePage />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}