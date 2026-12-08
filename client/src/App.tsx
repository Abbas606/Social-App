import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import "./App.css";

interface Profile {
  name: string;
  email: string;
  bio: string | null;
  profileImageUrl: string | null;
}

interface ProfileResponse {
  profile: Profile;
}

class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error("The server returned an unreadable response.");
  }

  if (!response.ok) {
    const message =
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : `The request failed (${response.status}).`;
    throw new ApiError(message, response.status);
  }

  return body as T;
}

function isHttpImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

interface SignInFormProps {
  error: string;
  busy: boolean;
  onSubmit: (email: string, password: string) => Promise<void>;
}

function SignInForm({ error, busy, onSubmit }: SignInFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit(email, password);
    setPassword("");
  }

  return (
    <main className="auth-layout">
      <section className="welcome-panel">
        <a className="brand brand-light" href="/" aria-label="Social App home">
          <span className="brand-mark">s</span>
          <span>socially</span>
        </a>
        <div className="welcome-copy">
          <p className="eyebrow">YOUR SPACE, YOUR PEOPLE</p>
          <h1>Good things happen when we stay connected.</h1>
          <p>
            Pick up where you left off and see what your community is sharing.
          </p>
        </div>
        <div className="welcome-orbit orbit-one" aria-hidden="true" />
        <div className="welcome-orbit orbit-two" aria-hidden="true" />
        <div className="welcome-orbit orbit-three" aria-hidden="true" />
        <p className="welcome-footer">A little closer, every day.</p>
      </section>

      <section className="signin-panel">
        <div className="mobile-brand">
          <a className="brand" href="/" aria-label="Social App home">
            <span className="brand-mark">s</span>
            <span>socially</span>
          </a>
        </div>
        <div className="signin-card">
          <p className="eyebrow">WELCOME BACK</p>
          <h2>Sign in to your account</h2>
          <p className="form-intro">
            Your profile and community are right where you left them.
          </p>

          <form onSubmit={handleSubmit}>
            <label htmlFor="email">Email address</label>
            <input
              autoComplete="email"
              id="email"
              name="email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              type="email"
              value={email}
            />

            <div className="password-label-row">
              <label htmlFor="password">Password</label>
            </div>
            <input
              autoComplete="current-password"
              id="password"
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
              type="password"
              value={password}
            />

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <button className="primary-button signin-button" disabled={busy}>
              {busy ? "Signing in..." : "Sign in"}
              {!busy && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <p className="privacy-note">
            Your sign-in token stays in a secure, HttpOnly cookie.
          </p>
        </div>
        <p className="signin-footer">A more thoughtful corner of the internet.</p>
      </section>
    </main>
  );
}

interface ProfileViewProps {
  profile: Profile;
  error: string;
  signingOut: boolean;
  onSignOut: () => void;
}

function ProfileView({
  profile,
  error,
  signingOut,
  onSignOut,
}: ProfileViewProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage =
    profile.profileImageUrl !== null &&
    isHttpImageUrl(profile.profileImageUrl) &&
    !imageFailed;

  return (
    <main className="profile-page">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Social App home">
          <span className="brand-mark">s</span>
          <span>socially</span>
        </a>
        <div className="topbar-actions">
          <span className="signed-in-label">
            <span className="status-dot" />
            Signed in
          </span>
          <button
            className="signout-button"
            disabled={signingOut}
            onClick={onSignOut}
            type="button"
          >
            {signingOut ? "Signing out..." : "Sign out"}
            <span aria-hidden="true">↗</span>
          </button>
        </div>
      </header>

      <section className="profile-shell">
        <div className="page-heading">
          <p className="eyebrow">YOUR ACCOUNT</p>
          <h1>Your profile</h1>
          <p>A little snapshot of you and how to find you.</p>
        </div>

        <article className="profile-card">
          <div className="profile-cover">
            <span className="cover-caption">YOUR SPACE</span>
            <div className="cover-sun" aria-hidden="true" />
            <div className="cover-hill cover-hill-back" aria-hidden="true" />
            <div className="cover-hill cover-hill-front" aria-hidden="true" />
          </div>

          <div className="profile-main">
            <div className="profile-avatar">
              {showImage ? (
                <img
                  alt={`${profile.name}'s profile`}
                  onError={() => setImageFailed(true)}
                  referrerPolicy="no-referrer"
                  src={profile.profileImageUrl ?? undefined}
                />
              ) : (
                <span aria-label="No profile image" role="img">
                  {profile.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
              )}
            </div>
            <div className="profile-heading">
              <p className="eyebrow">PROFILE</p>
              <h2>{profile.name}</h2>
              <p className="profile-handle">@{profile.name}</p>
            </div>
            <span className="profile-badge">
              <span aria-hidden="true">✦</span> Community member
            </span>
          </div>

          <div className="profile-details">
            <section className="detail-block">
              <div className="detail-icon email-icon" aria-hidden="true">
                @
              </div>
              <div>
                <p className="detail-label">EMAIL ADDRESS</p>
                <p className="detail-value">{profile.email}</p>
              </div>
            </section>

            <section className="detail-block bio-block">
              <div className="detail-icon bio-icon" aria-hidden="true">
                ✎
              </div>
              <div>
                <p className="detail-label">ABOUT YOU</p>
                <p className={`detail-value${profile.bio ? "" : " empty-value"}`}>
                  {profile.bio || "No bio added yet."}
                </p>
              </div>
            </section>
          </div>
        </article>

        <p className="profile-footnote">
          Your profile is a small introduction to the people you meet here.
        </p>
        {error && (
          <p className="form-error profile-error" role="alert">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [screen, setScreen] = useState<"loading" | "signin" | "profile" | "error">(
    "loading",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      const result = await requestJson<ProfileResponse>("/api/profile/me");
      setProfile(result.profile);
      setError("");
      setScreen("profile");
    } catch (requestError) {
      setProfile(null);
      if (requestError instanceof ApiError && requestError.status === 401) {
        setError("");
        setScreen("signin");
        return;
      }

      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load your profile.",
      );
      setScreen("error");
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  async function handleSignIn(email: string, password: string) {
    setBusy(true);
    setError("");
    try {
      await requestJson<{ token: string }>("/api/auth/signin", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      await loadProfile();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to sign in.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setBusy(true);
    setError("");
    try {
      await requestJson<{ message: string }>("/api/auth/signout", {
        method: "POST",
      });
      setProfile(null);
      setScreen("signin");
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        setProfile(null);
        setScreen("signin");
        setError("Your session expired. Please sign in again.");
      } else {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to sign out.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  if (screen === "loading") {
    return (
      <main className="loading-screen" aria-live="polite">
        <span className="loading-mark">s</span>
        <p>Finding your place...</p>
      </main>
    );
  }

  if (screen === "signin") {
    return <SignInForm busy={busy} error={error} onSubmit={handleSignIn} />;
  }

  if (screen === "error") {
    return (
      <main className="loading-screen error-screen">
        <span className="loading-mark">s</span>
        <h1>We couldn't load your profile.</h1>
        <p role="alert">{error}</p>
        <button className="primary-button" onClick={() => void loadProfile()}>
          Try again
        </button>
      </main>
    );
  }

  if (!profile) {
    return null;
  }

  return (
    <ProfileView
      error={error}
      onSignOut={() => void handleSignOut()}
      profile={profile}
      signingOut={busy}
    />
  );
}
