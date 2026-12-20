import {
  Camera,
  Check,
  ExternalLink,
  LoaderCircle,
  LogOut,
  Pencil,
  Plus,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { useAppContext } from "../../shared/context/AppContext.jsx";
import { EmptyState } from "../../shared/components/EmptyState.jsx";
import { PageSkeleton } from "../../shared/components/PageSkeleton.jsx";
import { useTheme } from "../../shared/theme/theme.js";
import { HANDLE_PATTERN, PLATFORMS, platformLogo, readHandles } from "../platforms/platformMeta.js";
import { AVATARS, avatarSrc, fallbackAvatarKey, isPresetAvatar } from "../../shared/avatars.js";
import Matrix from "../../components/ui/Matrix.jsx";
import "./profile-page.css";

const MAX_AVATAR_FILE_SIZE = 8 * 1024 * 1024;
const MAX_AVATAR_SIZE = 170 * 1024;

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read the processed image."));
    };
    reader.onerror = () => reject(new Error("Could not read the processed image."));
    reader.readAsDataURL(blob);
  });
}

function createAvatarImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = async () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const sourceSize = Math.min(image.naturalWidth, image.naturalHeight);
        const sourceX = (image.naturalWidth - sourceSize) / 2;
        const sourceY = (image.naturalHeight - sourceSize) / 2;

        for (const size of [360, 280, 220]) {
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Your browser could not process this image.");

          context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, size, size);
          for (const quality of [0.86, 0.72, 0.58]) {
            const blob = await new Promise((resolveBlob) => {
              canvas.toBlob(resolveBlob, "image/jpeg", quality);
            });
            if (blob && blob.size <= MAX_AVATAR_SIZE) {
              resolve(await readAsDataUrl(blob));
              return;
            }
          }
        }
        reject(new Error("This image could not be reduced below 170 KB. Try a smaller image."));
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Choose a valid image file."));
    };
    image.src = objectUrl;
  });
}

// Bits, hex and code punctuation. 0 and 1 are repeated so binary shows up most.
const CODE_GLYPHS = "0101010101010101ABCDEF{}[]()<>/\\=;+-*&|!?#$_:.%~^";

/** Code-rain backdrop that fills the page area behind the profile panel. */
export function ProfileBackdrop({ className = "profile-backdrop" }) {
  const { isDark } = useTheme();
  return (
    <Matrix
      className={className}
      glyphs={CODE_GLYPHS}
      color={isDark ? "#2fe38a" : "#0f8a55"}
      headColor={isDark ? "#e6fff0" : "#06301d"}
      opacity={isDark ? 0.75 : 0.85}
    />
  );
}

export function ProfilePage() {
  const { user, isSessionLoading, openAuthPage } = useAppContext();

  if (isSessionLoading) {
    return (
      <main className="page-content profile-page">
        <ProfileBackdrop />
        <PageSkeleton />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="page-content profile-page">
        <ProfileBackdrop />
        <EmptyState
          icon={UserRound}
          title="Sign in to see your profile"
          message="Your profile and platform handles are stored in your account."
          actionLabel="Sign In / Register"
          onAction={openAuthPage}
        />
      </main>
    );
  }

  return <ProfileView key={user._id} />;
}

const DETAIL_FIELDS = ["name"];

function ProfileView() {
  const { user, profile, updateProfile, logout } = useAppContext();
  const handles = readHandles(profile);
  const connected = PLATFORMS.filter((p) => handles[p.id]).length;

  const fileInputRef = useRef(null);
  const savedDetails = () => Object.fromEntries(DETAIL_FIELDS.map((key) => [key, profile[key] || ""]));
  const [details, setDetails] = useState(savedDetails);
  const [profileImage, setProfileImage] = useState(profile.profileImage || "");
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const isDirty =
    DETAIL_FIELDS.some((key) => details[key].trim() !== (profile[key] || "")) ||
    profileImage !== (profile.profileImage || "");

  const setField = (key) => (event) => {
    setDetails((current) => ({ ...current, [key]: event.target.value }));
    setFeedback(null);
  };

  const handleImageChange = async (event) => {
    const [file] = event.target.files || [];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFeedback({ type: "error", text: "Choose a JPG, PNG, or WebP image." });
      return;
    }
    if (file.size > MAX_AVATAR_FILE_SIZE) {
      setFeedback({ type: "error", text: "Choose an image smaller than 8 MB." });
      return;
    }
    try {
      setProfileImage(await createAvatarImage(file));
      setFeedback(null);
    } catch (error) {
      setFeedback({ type: "error", text: error.message });
    }
  };

  const saveDetails = async (event) => {
    event.preventDefault();
    if (!details.name.trim()) {
      setFeedback({ type: "error", text: "Your name can't be empty." });
      return;
    }
    setIsSaving(true);
    setFeedback(null);
    try {
      const trimmed = Object.fromEntries(DETAIL_FIELDS.map((key) => [key, details[key].trim()]));
      await updateProfile({ ...trimmed, profileImage });
      setDetails(trimmed);
      setFeedback({ type: "success", text: "Changes saved." });
    } catch (error) {
      setFeedback({ type: "error", text: error.message || "We couldn't save your profile. Please try again." });
    } finally {
      setIsSaving(false);
    }
  };

  const resetDetails = () => {
    setDetails(savedDetails());
    setProfileImage(profile.profileImage || "");
    setFeedback(null);
  };

  /** Saves one platform handle on its own; the other saved handles are kept as they are. */
  const saveHandle = async (id, value) => {
    const next = { ...handles, [id]: value };
    await updateProfile({ platformHandles: { ...next, gfg: next.geeksforgeeks } });
  };

  const displayName = details.name.trim() || "Your name";
  // What is showing now: a picked built-in avatar, an uploaded photo, or this account's default avatar.
  const shownAvatar = profileImage || fallbackAvatarKey(user?._id);
  const hasUpload = !isPresetAvatar(shownAvatar);
  const pickAvatar = (key) => {
    setProfileImage(key);
    setFeedback(null);
  };

  return (
    <main className="page-content profile-page">
      <ProfileBackdrop />
      <section className="profile-panel" aria-labelledby="profile-title">
        <header className="profile-panel-head">
          <h1 id="profile-title">Edit your profile</h1>
          <button className="profile-logout" type="button" onClick={logout}>
            <LogOut size={14} aria-hidden="true" />
            Log out
          </button>
        </header>

        <div className="profile-panel-body">
          <div className="profile-main">
            <form id="profile-details" className="profile-fields" onSubmit={saveDetails}>
              <label className="profile-field" htmlFor="profile-name">
                <span>Full Name</span>
                <input id="profile-name" autoComplete="name" maxLength={80} value={details.name} onChange={setField("name")} placeholder="Your name" />
              </label>

              <label className="profile-field" htmlFor="profile-email">
                <span>Email</span>
                <input id="profile-email" value={profile.email} readOnly aria-describedby="profile-email-note" />
                <small id="profile-email-note">Tied to your sign-in, so it can't be changed here.</small>
              </label>

            </form>

            <div className="profile-group">
              <div className="profile-group-copy">
                <strong>Platform handles</strong>
                <p>DevRhythm reads your public stats from these usernames.</p>
              </div>
              <ul className="profile-handles">
                {PLATFORMS.map((p) => (
                  <AccountRow key={p.id} platform={p} handle={handles[p.id]} onSave={(value) => saveHandle(p.id, value)} />
                ))}
              </ul>
            </div>
          </div>

          <aside className="profile-side" aria-label="Avatar">
            <div className="profile-group-copy">
              <strong>Avatar</strong>
              <p>Pick a character, or upload your own photo (JPG, PNG or WebP, up to 8 MB).</p>
            </div>

            <button
              className="profile-avatar"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload a profile photo"
            >
              <img src={avatarSrc(shownAvatar)} alt="" />
              <span className="profile-avatar-overlay" aria-hidden="true">
                <Camera size={20} />
              </span>
            </button>
            <input
              ref={fileInputRef}
              className="profile-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageChange}
              tabIndex={-1}
              aria-hidden="true"
            />

            <div className="profile-identity">
              <strong>{displayName}</strong>
              <span>{connected} of {PLATFORMS.length} platforms connected</span>
            </div>

            <div className="profile-avatar-picker" role="radiogroup" aria-label="Choose an avatar">
              {AVATARS.map((avatar) => (
                <button
                  key={avatar.key}
                  type="button"
                  role="radio"
                  aria-checked={shownAvatar === avatar.key}
                  aria-label={avatar.name}
                  title={avatar.name}
                  className="profile-avatar-option"
                  onClick={() => pickAvatar(avatar.key)}
                >
                  <img src={avatar.src} alt="" />
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={hasUpload}
                aria-label={hasUpload ? "Your uploaded photo. Choose another" : "Upload your own photo"}
                title="Upload your own"
                className="profile-avatar-option is-upload"
                onClick={() => fileInputRef.current?.click()}
              >
                {hasUpload ? <img src={shownAvatar} alt="" /> : <Upload size={16} aria-hidden="true" />}
              </button>
            </div>
          </aside>
        </div>

        <footer className="profile-panel-foot">
          <span className={`profile-feedback ${feedback ? `is-${feedback.type}` : ""}`} role="status" aria-live="polite">
            {feedback?.type === "success" && <Check size={14} aria-hidden="true" />}
            {feedback?.text}
          </span>
          <div className="profile-panel-actions">
            <button className="profile-button" type="button" onClick={resetDetails} disabled={!isDirty || isSaving}>
              Cancel
            </button>
            <button className="profile-button is-primary" type="submit" form="profile-details" disabled={!isDirty || isSaving}>
              {isSaving && <LoaderCircle className="profile-spin" size={15} aria-hidden="true" />}
              {isSaving ? "Saving" : "Save Changes"}
            </button>
          </div>
        </footer>
      </section>
    </main>
  );
}

function AccountRow({ platform: p, handle, onSave }) {
  const { isDark } = useTheme();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(handle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const color = isDark ? p.darkColor : p.color;

  const startEdit = () => {
    setValue(handle);
    setError("");
    setEditing(true);
  };

  const cancel = () => {
    setEditing(false);
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    const next = value.trim();
    if (!HANDLE_PATTERN.test(next)) {
      setError("Letters, numbers, dot, dash and underscore only.");
      return;
    }
    if (next === handle) {
      setEditing(false);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave(next);
      setEditing(false);
    } catch (err) {
      setError(err.message || "Couldn't save this handle.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={`profile-handle${editing ? " is-editing" : ""}`} style={{ "--pc": color }}>
      <span className="profile-handle-label">
        <img src={platformLogo(p, isDark)} alt="" draggable={false} />
        {editing ? <label htmlFor={`handle-${p.id}`}>{p.name}</label> : p.name}
      </span>

      {editing ? (
        <form className="profile-handle-form" onSubmit={submit}>
          <div className="profile-handle-box is-input">
            <span aria-hidden="true">@</span>
            <input
              id={`handle-${p.id}`}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              maxLength={40}
              value={value}
              placeholder={`${p.name} username`}
              aria-describedby={`handle-${p.id}-note`}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") cancel();
              }}
            />
          </div>
          <button className="profile-icon-button is-confirm" type="submit" disabled={busy} aria-label={`Save ${p.name} handle`}>
            {busy ? <LoaderCircle className="profile-spin" size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
          </button>
          <button className="profile-icon-button" type="button" onClick={cancel} disabled={busy} aria-label="Cancel">
            <X size={15} aria-hidden="true" />
          </button>
          <small id={`handle-${p.id}-note`} className={error ? "is-error" : ""}>
            {error || "Enter saves, Esc cancels. Leave empty to disconnect."}
          </small>
        </form>
      ) : (
        <div className="profile-handle-form">
          <div className="profile-handle-box">
            {handle ? (
              <a href={p.url(encodeURIComponent(handle))} target="_blank" rel="noreferrer">
                @{handle}
                <ExternalLink size={12} aria-hidden="true" />
              </a>
            ) : (
              <span className="is-empty">Not connected</span>
            )}
          </div>
          <button className="profile-icon-button" type="button" onClick={startEdit} aria-label={`${handle ? "Edit" : "Add"} ${p.name} handle`} title={handle ? "Edit" : "Add"}>
            {handle ? <Pencil size={14} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
          </button>
        </div>
      )}
    </li>
  );
}
