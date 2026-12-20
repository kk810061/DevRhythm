import { Check, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAppContext } from "../../shared/context/AppContext.jsx";
import { useTheme } from "../../shared/theme/theme.js";
import { HANDLE_PATTERN, PLATFORMS, platformLogo, readHandles } from "../platforms/platformMeta.js";
import { ProfileBackdrop } from "./ProfilePage.jsx";
import "./profile-page.css";
import "./connect-platforms.css";

/**
 * First-run card shown once, right after an account is created: asks for the usernames of the
 * platforms the person uses. Continue saves them and opens the home page; Skip leaves them empty.
 */
export function ConnectPlatforms() {
  const { profile, updateProfile, finishConnectingPlatforms } = useAppContext();
  const [handles, setHandles] = useState(() => readHandles(profile));
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const firstInputRef = useRef(null);

  useEffect(() => {
    firstInputRef.current?.focus();
  }, []);

  const filled = PLATFORMS.filter((p) => handles[p.id].trim()).length;

  const setHandle = (id) => (event) => {
    const value = event.target.value;
    setHandles((current) => ({ ...current, [id]: value }));
    setErrors((current) => ({ ...current, [id]: "" }));
    setSaveError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!filled || isSaving) return;

    const trimmed = Object.fromEntries(PLATFORMS.map((p) => [p.id, handles[p.id].trim()]));
    const invalid = Object.fromEntries(
      PLATFORMS.filter((p) => !HANDLE_PATTERN.test(trimmed[p.id])).map((p) => [p.id, "Letters, numbers, dot, dash and underscore only."]),
    );
    if (Object.keys(invalid).length) {
      setErrors(invalid);
      document.getElementById(`connect-${Object.keys(invalid)[0]}`)?.focus();
      return;
    }

    setIsSaving(true);
    setSaveError("");
    try {
      await updateProfile({ platformHandles: { ...trimmed, gfg: trimmed.geeksforgeeks } });
      finishConnectingPlatforms();
    } catch (error) {
      setSaveError(error.message || "We couldn't save your handles. Try again.");
      setIsSaving(false);
    }
  };

  return (
    <div className="connect-screen">
      <ProfileBackdrop className="connect-backdrop" />
      <section className="connect-card profile-panel" role="dialog" aria-modal="true" aria-labelledby="connect-title" aria-describedby="connect-intro">
        <header className="connect-head">
          <h1 id="connect-title">Connect your platforms</h1>
          <p id="connect-intro">
            Add your username on each site you use. DevRhythm reads your public stats from them, so there's
            no password to share. Fill in as many or as few as you like.
          </p>
        </header>

        <form className="connect-form" onSubmit={submit} noValidate>
          <ul className="connect-list">
            {PLATFORMS.map((p, index) => (
              <ConnectRow
                key={p.id}
                platform={p}
                value={handles[p.id]}
                error={errors[p.id]}
                onChange={setHandle(p.id)}
                inputRef={index === 0 ? firstInputRef : undefined}
              />
            ))}
          </ul>

          <footer className="connect-foot">
            <p className={`connect-note${saveError ? " is-error" : ""}`} role="status" aria-live="polite">
              {saveError || "You can add or change these later on your profile page."}
            </p>
            <div className="connect-actions">
              <button className="profile-button" type="button" onClick={finishConnectingPlatforms} disabled={isSaving}>
                Skip for now
              </button>
              <button className="profile-button connect-continue" type="submit" disabled={!filled || isSaving}>
                {isSaving && <LoaderCircle className="profile-spin" size={15} aria-hidden="true" />}
                {isSaving ? "Saving" : "Continue"}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}

function ConnectRow({ platform: p, value, error, onChange, inputRef }) {
  const { isDark } = useTheme();
  const id = `connect-${p.id}`;
  const isFilled = Boolean(value.trim());

  return (
    <li className={`connect-row${isFilled ? " is-filled" : ""}`} style={{ "--pc": isDark ? p.darkColor : p.color }}>
      <label className="connect-label" htmlFor={id}>
        <img src={platformLogo(p, isDark)} alt="" width="20" height="20" draggable={false} />
        <span>
          <strong>{p.name}</strong>
          <small>{p.tagline}</small>
        </span>
      </label>
      <div className="connect-field">
        <div className="connect-input">
          <span aria-hidden="true">@</span>
          <input
            ref={inputRef}
            id={id}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={40}
            value={value}
            placeholder="username"
            aria-invalid={error ? "true" : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={onChange}
          />
          {isFilled && !error && <Check className="connect-tick" size={15} aria-hidden="true" />}
        </div>
        {error && <small id={`${id}-error`} className="connect-error">{error}</small>}
      </div>
    </li>
  );
}
