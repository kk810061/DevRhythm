import {
  BarChart3,
  CalendarDays,
  LayoutDashboard,
} from "lucide-react";
import { AiCoachWidget } from "../features/ai-coach";
import { CalendarPage } from "../features/calendar";
import { DashboardPage } from "../features/dashboard";
import { PlatformsPage } from "../features/platforms";
import { AuthPage } from "../features/auth";
import { ConnectPlatforms, ProfilePage } from "../features/profile";
import { NotFoundPage } from "../features/notfound";
import { AppShell } from "../shared/components/AppShell.jsx";
import { AppProvider, useAppContext } from "../shared/context/AppContext.jsx";
import { ErrorBoundary } from "../shared/components/ErrorBoundary.jsx";

function AppContent() {
  const {
    activePage,
    setActivePage,
    closeAuthPage,
    isConnectingPlatforms,
  } = useAppContext();

  const handleNavigate = (page) => {
    if (page === activePage) return;
    setActivePage(page);
  };

  const navigation = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "platforms", label: "Platform Stats", icon: BarChart3 },
    { id: "calendar", label: "Contests & Events", icon: CalendarDays },
  ];

  if (activePage === "auth") {
    return <AuthPage onClose={closeAuthPage} />;
  }

  // Right after sign-up, before anything else.
  if (isConnectingPlatforms) {
    return <ConnectPlatforms />;
  }

  const knownPages = ["overview", "platforms", "calendar", "profile"];
  if (!knownPages.includes(activePage)) {
    return <NotFoundPage />;
  }

  const renderActivePage = () => {
    switch (activePage) {
      case "platforms":
        return <PlatformsPage />;
      case "calendar":
        return <CalendarPage />;
      case "profile":
        return <ProfilePage />;
      case "overview":
      default:
        return <DashboardPage />;
    }
  };

  return (
    <AppShell
      navigation={navigation}
      activePage={activePage}
      onNavigate={handleNavigate}
    >
      <ErrorBoundary onGoHome={() => handleNavigate("overview")}>
        {renderActivePage()}
      </ErrorBoundary>
      <AiCoachWidget />
    </AppShell>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
