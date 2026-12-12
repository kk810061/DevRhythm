import { useState } from "react";
import { AlertTriangle, RefreshCw, X } from "lucide-react";
import { useAppContext } from "../context/AppContext.jsx";
import "./ConnectionBanner.css";

// Shows when the backend or database is unavailable, and any action that just failed.
export function ConnectionBanner() {
  const { connection, retryConnection, actionError, clearActionError } = useAppContext();
  const [isRetrying, setIsRetrying] = useState(false);

  let problem = null;
  if (connection.api === "offline") {
    problem = {
      title: "Can't reach the server",
      message: "The backend is not responding, so live data, sign-in and your saved data are unavailable.",
    };
  } else if (connection.api === "online" && connection.database === false) {
    problem = {
      title: "Database not connected",
      message: "Sign-in, your profile, applications and saved activity are unavailable until the database is back.",
    };
  }

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      await retryConnection();
    } finally {
      setIsRetrying(false);
    }
  };

  if (!problem && !actionError) return null;

  return (
    <div className="connection-banner-stack">
      {problem && (
        <div className="connection-banner is-problem" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <div className="connection-banner-text">
            <strong>{problem.title}</strong>
            <span>{problem.message}</span>
          </div>
          <button type="button" className="button button-secondary button-sm" onClick={handleRetry} disabled={isRetrying}>
            <RefreshCw size={13} aria-hidden="true" /> {isRetrying ? "Checking…" : "Retry"}
          </button>
        </div>
      )}
      {actionError && (
        <div className="connection-banner is-action" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <div className="connection-banner-text">
            <span>{actionError}</span>
          </div>
          <button type="button" className="connection-banner-close" onClick={clearActionError} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
