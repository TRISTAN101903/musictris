import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AuthModal } from './components/AuthModal';
import { IntroSplash } from './components/IntroSplash';
import { StatsPage } from './pages/StatsPage';
import { AuthProvider } from './context/AuthContext';
import { PlayerProvider } from './context/PlayerContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ChartsPage } from './pages/ChartsPage';
import { AlbumDetailPage, ArtistDetailPage, PlaylistDetailPage } from './pages/DetailPages';
import { HomePage } from './pages/HomePage';
import { IdentifyPage } from './pages/IdentifyPage';
import { LibraryPage } from './pages/LibraryPage';
import { MoodHubDetailPage } from './pages/MoodHubDetailPage';
import { MoodHubsPage } from './pages/MoodHubsPage';
import { OfflinePage } from './pages/OfflinePage';
import { SearchPage } from './pages/SearchPage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PlayerProvider>
          <AppShell>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/moods" element={<MoodHubsPage />} />
              <Route path="/moods/:slug" element={<MoodHubDetailPage />} />
              <Route path="/charts" element={<ChartsPage />} />
              <Route path="/identify" element={<IdentifyPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="/offline" element={<OfflinePage />} />
              <Route path="/artist/:id" element={<ArtistDetailPage />} />
              <Route path="/album/:id" element={<AlbumDetailPage />} />
              <Route path="/playlist/:idOrSlug" element={<PlaylistDetailPage />} />
              <Route path="/admin" element={<AdminDashboardPage />} />
            </Routes>
          </AppShell>
          <AuthModal />
          <IntroSplash />
        </PlayerProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
