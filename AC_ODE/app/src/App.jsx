import { useMemo } from 'react';
import './assets/App.css';
import { Route, Routes, Outlet, Link, HashRouter } from 'react-router-dom';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { buildTheme } from './theme/theme';
import { useThemeMode } from './theme/useThemeMode';
import Search from './screens/Search';
import ButtonAppBar from './components/ButtonAppBar';
import Home from './screens/Home';
import Household from './screens/Household';
import Person from './screens/Person';
import Ranker from './screens/Ranker';
import util from './assets/util';
import MockFormPlayerWrapper from './components/MockFormPlayerWrapper';
import { GlobalStateProvider } from './assets/GlobalContext';

const TablesApp = () => (
  <>
    <ButtonAppBar />
    <Outlet />
  </>
);

const SurveyInjectedComponent = () => (
  <>
    <Outlet />
  </>
);

export default function App({ formulusApi, useMockFormPlayer = false }) {
  util.log('App starting with Formulus API:', !!formulusApi);
  const themeMode = useThemeMode(formulusApi);
  const theme = useMemo(() => buildTheme(themeMode), [themeMode]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <GlobalStateProvider>
        <HashRouter>
          <Routes>
            <Route element={<TablesApp />}>
              <Route index path="/" element={<Home formulusApi={formulusApi} />} />
              <Route path="hh" element={<Household formulusApi={formulusApi} />} />
              <Route path="person" element={<Person formulusApi={formulusApi} />} />
              <Route path="search" element={<Search formulusApi={formulusApi} />} />
            </Route>
            <Route element={<SurveyInjectedComponent />}>
              <Route
                path="survey/search"
                element={<Search display_variant="survey" formulusApi={formulusApi} />}
              />
              <Route path="survey/ranker" element={<Ranker formulusApi={formulusApi} />} />
            </Route>
            <Route path="*" element={<NoMatch />} />
          </Routes>
          {useMockFormPlayer && <MockFormPlayerWrapper />}
        </HashRouter>
      </GlobalStateProvider>
    </ThemeProvider>
  );
}

function NoMatch() {
  const path = window.location.href;
  return (
    <div>
      <h2>
        <b style={{ color: 'red' }}>{path}</b>
      </h2>
      <h3>Oops - the requested page doesn&apos;t exist! Nothing to see here!</h3>
      <p>
        <Link to="/">Return to start</Link>
      </p>
    </div>
  );
}
