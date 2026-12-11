import React, { useEffect } from 'react';
import { Footer } from './components/Footer.tsx';
import { Navbar } from './components/Navbar.tsx';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { ComparePricesPage } from './pages/ComparePricesPage.tsx';
import { CropDetailPage } from './pages/CropDetailPage.tsx';
import { CropsPage } from './pages/CropsPage.tsx';
import { Error403Page, Error404Page, Error500Page } from './pages/ErrorPages.tsx';
import { FarmerDashboardPage } from './pages/FarmerDashboardPage.tsx';
import { FavouritesPage } from './pages/FavouritesPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { MarketsPage } from './pages/MarketsPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { RegisterPage } from './pages/RegisterPage.tsx';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col bg-[#FAF8F2] text-[#2A211B]">
          <main className="flex-1 flex items-center justify-center">
            <Error500Page />
          </main>
        </div>
      );
    }
    return this.props.children;
  }
}

const MainRouter: React.FC = () => {
  const { view, user, authLoading, navigate } = useApp();

  useEffect(() => {
    if (
      !authLoading &&
      !user &&
      (view === 'admin-dashboard' || view === 'farmer-dashboard' || view === 'profile')
    ) {
      navigate('login', { replace: true });
    }
  }, [authLoading, navigate, user, view]);

  const renderContent = () => {
    if (view === 'admin-dashboard') {
      if (authLoading || !user) return null;
      if (user.role !== 'ADMIN') return <Error403Page />;
      return <AdminDashboardPage />;
    }
    if (view === 'farmer-dashboard') {
      if (authLoading || !user) return null;
      if (user.role !== 'FARMER' && user.role !== 'ADMIN') return <Error403Page />;
      return <FarmerDashboardPage />;
    }

    switch (view) {
      case 'home':
        return <HomePage />;
      case 'crops':
        return <CropsPage />;
      case 'crop-detail':
        return <CropDetailPage />;
      case 'compare':
        return <ComparePricesPage />;
      case 'markets':
        return <MarketsPage />;
      case 'favourites':
        return <FavouritesPage />;
      case 'profile':
        return <ProfilePage />;
      case 'login':
        return <LoginPage />;
      case 'register':
        return <RegisterPage />;
      case 'forbidden':
        return <Error403Page />;
      case 'server-error':
        return <Error500Page />;
      case 'not-found':
      default:
        return <Error404Page />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F2] text-[#2A211B]">
      <Navbar />
      <main className="flex-1">{renderContent()}</main>
      <Footer />
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppErrorBoundary>
        <MainRouter />
      </AppErrorBoundary>
    </AppProvider>
  );
}
