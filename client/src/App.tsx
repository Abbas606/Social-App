// The client/src folder contains the React screens and browser-side app behavior.
import { useCallback, useEffect, useRef, useState } from "react";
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

interface ProfileUpdate {
  name: string;
  bio: string | null;
  profileImageUrl?: null;
}

interface Post {
  id: string;
  subject: string;
  body: string | null;
  imageUrl: string | null;
  createdAt: string;
  author: { username: string };
  likeCount: number;
  commentCount: number;
  likedByCurrentUser: boolean;
}

interface PostResponse {
  post: Post;
}

interface PostLikeResponse {
  postId: string;
  likeCount: number;
  likedByCurrentUser: boolean;
}

interface PostComment {
  id: string;
  body: string;
  createdAt: string;
  user: { username: string; profileImageUrl: string | null };
}

interface PostCommentsPageResponse {
  comments: PostComment[];
  nextCursor: string | null;
}

interface CreatePostCommentResponse {
  comment: PostComment;
  commentCount: number;
}

interface PostsPageResponse {
  posts: Post[];
  nextCursor: string | null;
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
  if (
    init?.body &&
    !(init.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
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
  if (
    /^\/uploads\/(?:profile-images\/[a-f0-9-]{36}\.(jpg|png|webp)|post-images\/[a-f0-9-]{36}\.webp)$/.test(
      value,
    )
  ) {
    return true;
  }

  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function PostCommentAvatar({
  username,
  imageUrl,
}: {
  username: string;
  imageUrl: string | null;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage =
    imageUrl !== null && isHttpImageUrl(imageUrl) && !imageFailed;

  return (
    <img
      alt=""
      className="post-comment-avatar"
      onError={() => setImageFailed(true)}
      src={showImage ? imageUrl : "/default-avatar.svg"}
      title={`${username}'s profile image`}
    />
  );
}

interface SignInFormProps {
  error: string;
  busy: boolean;
  onSubmit: (email: string, password: string) => Promise<void>;
  onSwitchToSignUp: () => void;
}

function SignInForm({
  error,
  busy,
  onSubmit,
  onSwitchToSignUp,
}: SignInFormProps) {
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
          <p className="auth-switch">
            New to socially?{" "}
            <button onClick={onSwitchToSignUp} type="button">
              Create an account
            </button>
          </p>
        </div>
        <p className="signin-footer">A more thoughtful corner of the internet.</p>
      </section>
    </main>
  );
}

interface SignUpFormProps {
  error: string;
  busy: boolean;
  onSubmit: (name: string, email: string, password: string) => Promise<void>;
  onSwitchToSignIn: () => void;
}

function SignUpForm({
  error,
  busy,
  onSubmit,
  onSwitchToSignIn,
}: SignUpFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit(name, email, password);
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
          <p>Join your community and start sharing what matters to you.</p>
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
          <p className="eyebrow">JOIN THE COMMUNITY</p>
          <h2>Create your account</h2>
          <p className="form-intro">
            Set up your profile to start sharing with your community.
          </p>

          <form onSubmit={handleSubmit}>
            <label htmlFor="signup-name">Username</label>
            <input
              autoComplete="username"
              id="signup-name"
              maxLength={100}
              minLength={3}
              onChange={(event) => setName(event.target.value)}
              pattern="[A-Za-z0-9_]+"
              placeholder="Choose a username"
              required
              title="Use 3–100 letters, numbers, or underscores."
              value={name}
            />

            <label htmlFor="signup-email">Email address</label>
            <input
              autoComplete="email"
              id="signup-email"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              type="email"
              value={email}
            />

            <label htmlFor="signup-password">Password</label>
            <input
              autoComplete="new-password"
              id="signup-password"
              maxLength={72}
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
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
              {busy ? "Creating account..." : "Create account"}
              {!busy && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <p className="auth-switch">
            Already have an account?{" "}
            <button onClick={onSwitchToSignIn} type="button">
              Sign in
            </button>
          </p>
        </div>
        <p className="signin-footer">A more thoughtful corner of the internet.</p>
      </section>
    </main>
  );
}

interface ProfileViewProps {
  profile: Profile;
  posts: Post[];
  feedError: string;
  loadingPosts: boolean;
  hasMorePosts: boolean;
  error: string;
  signingOut: boolean;
  saving: boolean;
  creatingPost: boolean;
  onSignOut: () => void;
  onSave: (update: ProfileUpdate) => Promise<void>;
  onUploadImage: (image: File) => Promise<void>;
  onCreatePost: (
    subject: string,
    body: string,
    image: File | null,
  ) => Promise<void>;
  onLoadMorePosts: () => void;
  onRetryPosts: () => void;
  pendingLikePostIds: string[];
  likeErrors: Record<string, string>;
  onSetPostLiked: (postId: string, liked: boolean) => Promise<void>;
  onCommentCountChange: (postId: string, commentCount: number) => void;
}

interface PostCommentsProps {
  postId: string;
  commentCount: number;
  currentUser: {
    name: string;
    profileImageUrl: string | null;
  };
  onCommentCountChange: (postId: string, commentCount: number) => void;
}

function PostComments({
  postId,
  commentCount,
  currentUser,
  onCommentCountChange,
}: PostCommentsProps) {
  const [expanded, setExpanded] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");

  async function loadComments(cursor: string | null, append: boolean) {
    setLoading(true);
    setError("");
    try {
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
      const result = await requestJson<PostCommentsPageResponse>(
        `/api/posts/${encodeURIComponent(postId)}/comments${query}`,
      );
      setComments((current) =>
        append ? [...current, ...result.comments] : result.comments,
      );
      setNextCursor(result.nextCursor);
      setLoaded(true);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load comments.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleComments() {
    if (expanded) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    if (!loaded) {
      await loadComments(null, false);
    }
  }

  async function handleSubmitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const optimisticId = `pending-${crypto.randomUUID()}`;
    const optimisticComment: PostComment = {
      id: optimisticId,
      body: body.trim(),
      createdAt: new Date().toISOString(),
      user: {
        username: currentUser.name,
        profileImageUrl: currentUser.profileImageUrl,
      },
    };
    setComments((current) =>
      [...current, optimisticComment].sort(
        (left, right) =>
          new Date(left.createdAt).getTime() -
            new Date(right.createdAt).getTime() ||
          left.id.localeCompare(right.id),
      ),
    );
    setBody("");
    setExpanded(true);
    onCommentCountChange(postId, commentCount + 1);

    try {
      const result = await requestJson<CreatePostCommentResponse>(
        `/api/posts/${encodeURIComponent(postId)}/comments`,
        {
          method: "POST",
          body: JSON.stringify({ body }),
        },
      );
      setComments((current) =>
        current
          .map((comment) =>
            comment.id === optimisticId ? result.comment : comment,
          )
          .sort(
            (left, right) =>
              new Date(left.createdAt).getTime() -
                new Date(right.createdAt).getTime() ||
              left.id.localeCompare(right.id),
          ),
      );
      onCommentCountChange(postId, result.commentCount);
      setLoaded(true);
      setExpanded(true);
    } catch (requestError) {
      setComments((current) =>
        current.filter((comment) => comment.id !== optimisticId),
      );
      setBody(body);
      onCommentCountChange(postId, commentCount);
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to publish your comment.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="post-comments" aria-label="Post comments">
      <button
        className="comments-toggle"
        aria-expanded={expanded}
        onClick={() => void handleToggleComments()}
        type="button"
      >
        {expanded ? "Hide comments" : "View comments"} ({commentCount})
      </button>
      {expanded && (
        <div className="comments-content">
          {loading && !loaded && (
            <p className="comments-status" aria-live="polite">
              Loading comments...
            </p>
          )}
          {loaded && comments.length === 0 && (
            <p className="comments-empty">No comments yet. Be the first to comment.</p>
          )}
          {comments.map((comment) => (
            <article className="post-comment" key={comment.id}>
              <PostCommentAvatar
                imageUrl={comment.user.profileImageUrl}
                username={comment.user.username}
              />
              <div className="post-comment-content">
                <div className="post-comment-meta">
                  <strong>{comment.user.username}</strong>
                  <time dateTime={comment.createdAt}>
                    {new Date(comment.createdAt).toLocaleString()}
                  </time>
                </div>
                <p>{comment.body}</p>
              </div>
            </article>
          ))}
          {error && (
            <p className="form-error comment-error" role="alert">
              {error}
            </p>
          )}
          {error && (
            <button
              className="comments-action"
              disabled={loading}
              onClick={() =>
                void loadComments(
                  loaded ? nextCursor : null,
                  loaded && nextCursor !== null,
                )
              }
              type="button"
            >
              Retry loading comments
            </button>
          )}
          {nextCursor && (
            <button
              className="comments-action"
              disabled={loading}
              onClick={() => void loadComments(nextCursor, true)}
              type="button"
            >
              {loading ? "Loading..." : "Load newer comments"}
            </button>
          )}
          <form className="comment-composer" onSubmit={handleSubmitComment}>
            <label className="visually-hidden" htmlFor={`comment-${postId}`}>
              Write a comment
            </label>
            <textarea
              id={`comment-${postId}`}
              disabled={submitting}
              maxLength={1000}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Write a comment..."
              required
              rows={2}
              value={body}
            />
            <div className="comment-composer-footer">
              <span>{body.length}/1000</span>
              <button
                className="comments-action"
                disabled={submitting || body.trim().length === 0}
                type="submit"
              >
                {submitting ? "Posting..." : "Comment"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

function ProfileView({
  profile,
  posts,
  feedError,
  loadingPosts,
  hasMorePosts,
  error,
  signingOut,
  saving,
  creatingPost,
  onSignOut,
  onSave,
  onUploadImage,
  onCreatePost,
  onLoadMorePosts,
  onRetryPosts,
  pendingLikePostIds,
  likeErrors,
  onSetPostLiked,
  onCommentCountChange,
}: ProfileViewProps) {
  const [activeView, setActiveView] = useState<"feed" | "create" | "profile">(
    "feed",
  );
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile.name);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [imageFailed, setImageFailed] = useState(false);
  const [postSubject, setPostSubject] = useState("");
  const [postBody, setPostBody] = useState("");
  const [postImage, setPostImage] = useState<File | null>(null);
  const [postError, setPostError] = useState("");
  const postImageInput = useRef<HTMLInputElement>(null);
  const showImage =
    profile.profileImageUrl !== null &&
    isHttpImageUrl(profile.profileImageUrl) &&
    !imageFailed;

  useEffect(() => {
    setImageFailed(false);
  }, [profile.profileImageUrl]);

  function startEditing() {
    setName(profile.name);
    setBio(profile.bio ?? "");
    setSelectedImage(null);
    setRemoveImage(false);
    setSaveError("");
    setEditing(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError("");
    try {
      if (selectedImage) {
        await onUploadImage(selectedImage);
      }

      await onSave({
        name,
        bio: bio.trim() || null,
        ...(removeImage && { profileImageUrl: null }),
      });
      setEditing(false);
    } catch (requestError) {
      setSaveError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to update your profile.",
      );
    }
  }

  async function handleCreatePost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPostError("");
    try {
      await onCreatePost(postSubject, postBody, postImage);
      setPostSubject("");
      setPostBody("");
      setPostImage(null);
      setActiveView("feed");
      if (postImageInput.current) {
        postImageInput.current.value = "";
      }
    } catch (requestError) {
      setPostError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to publish your post.",
      );
    }
  }

  return (
    <main className="profile-page">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Social App home">
          <span className="brand-mark">s</span>
          <span>socially</span>
        </a>
        <nav className="main-navigation" aria-label="Main navigation">
          <button
            aria-current={activeView === "feed" ? "page" : undefined}
            className={activeView === "feed" ? "active" : ""}
            onClick={() => setActiveView("feed")}
            type="button"
          >
            Feed
          </button>
          <button
            aria-current={activeView === "create" ? "page" : undefined}
            className={activeView === "create" ? "active" : ""}
            onClick={() => setActiveView("create")}
            type="button"
          >
            Create post
          </button>
          <button
            aria-current={activeView === "profile" ? "page" : undefined}
            className={activeView === "profile" ? "active" : ""}
            onClick={() => setActiveView("profile")}
            type="button"
          >
            Profile
          </button>
        </nav>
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
          <p className="eyebrow">
            {activeView === "feed"
              ? "YOUR COMMUNITY"
              : activeView === "create"
                ? "SHARE WITH YOUR COMMUNITY"
                : "YOUR ACCOUNT"}
          </p>
          <h1>
            {activeView === "feed"
              ? "Community feed"
              : activeView === "create"
                ? "Create a post"
                : "Your profile"}
          </h1>
          <p>
            {activeView === "feed"
              ? "See what your community is sharing."
              : activeView === "create"
                ? "Share a thought, a photo, or both."
                : "A little snapshot of you and how to find you."}
          </p>
        </div>

        {activeView === "profile" && (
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
                <img
                  alt={`Default avatar for ${profile.name}`}
                  src="/default-avatar.svg"
                />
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
            {!editing && (
              <button
                className="edit-profile-button"
                onClick={startEditing}
                type="button"
              >
                <span aria-hidden="true">✎</span>
                Edit profile
              </button>
            )}
          </div>

          {editing ? (
            <form className="profile-edit-form" onSubmit={handleSave}>
              <div className="edit-form-grid">
                <label className="edit-field" htmlFor="profile-name">
                  <span>Name</span>
                  <input
                    autoComplete="nickname"
                    id="profile-name"
                    maxLength={100}
                    minLength={3}
                    onChange={(event) => setName(event.target.value)}
                    pattern="[A-Za-z0-9_]+"
                    required
                    title="Use 3–100 letters, numbers, or underscores."
                    value={name}
                  />
                  <small>Your name can use letters, numbers, and underscores.</small>
                </label>

                <label className="edit-field" htmlFor="profile-email">
                  <span>Email address</span>
                  <input
                    id="profile-email"
                    readOnly
                    type="email"
                    value={profile.email}
                  />
                  <small>Email addresses can't be changed here.</small>
                </label>

                <label className="edit-field edit-field-wide" htmlFor="profile-bio">
                  <span>Bio</span>
                  <textarea
                    id="profile-bio"
                    maxLength={300}
                    onChange={(event) => setBio(event.target.value)}
                    placeholder="A little about you..."
                    rows={4}
                    value={bio}
                  />
                  <small>{bio.length}/300 characters</small>
                </label>

                <label
                  className="edit-field edit-field-wide"
                  htmlFor="profile-image"
                >
                  <span>Profile image</span>
                  <input
                    accept="image/jpeg,image/png,image/webp"
                    id="profile-image"
                    onChange={(event) => {
                      const image = event.target.files?.[0] ?? null;
                      setSaveError("");
                      if (image && image.size > 5 * 1024 * 1024) {
                        setSelectedImage(null);
                        setSaveError("Profile images must be 5 MB or smaller.");
                        event.target.value = "";
                        return;
                      }
                      setSelectedImage(image);
                      setRemoveImage(false);
                    }}
                    type="file"
                  />
                  <small>
                    JPEG, PNG, or WebP; maximum file size 5 MB.
                    {selectedImage ? ` Selected: ${selectedImage.name}` : ""}
                  </small>
                  {(profile.profileImageUrl || selectedImage) && (
                    <button
                      className="remove-image-button"
                      onClick={() => {
                        if (selectedImage) {
                          setSelectedImage(null);
                        } else {
                          setRemoveImage(!removeImage);
                        }
                        const input = document.getElementById(
                          "profile-image",
                        ) as HTMLInputElement | null;
                        if (input) input.value = "";
                      }}
                      type="button"
                    >
                      {selectedImage
                        ? "Discard selected image"
                        : removeImage
                          ? "Keep current image"
                          : "Remove image"}
                    </button>
                  )}
                </label>
              </div>

              {saveError && (
                <p className="form-error edit-error" role="alert">
                  {saveError}
                </p>
              )}

              <div className="edit-actions">
                <button
                  className="cancel-edit-button"
                  disabled={saving}
                  onClick={() => {
                    setEditing(false);
                    setSaveError("");
                  }}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="primary-button save-profile-button"
                  disabled={saving}
                  type="submit"
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          ) : (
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
          )}
        </article>
        )}

        <section
          className="posts-section"
          aria-labelledby={
            activeView === "create" ? "create-post-heading" : "feed-heading"
          }
        >
          <div className="posts-section-heading">
            {activeView === "create" ? (
              <>
                <p className="eyebrow">SHARE WITH YOUR COMMUNITY</p>
                <h2 id="create-post-heading">Create a post</h2>
              </>
            ) : (
              <>
                <p className="eyebrow">WHAT'S HAPPENING</p>
                <h2 id="feed-heading">Recent posts</h2>
              </>
            )}
          </div>
          {activeView === "create" && (
          <form className="post-composer" onSubmit={handleCreatePost}>
            <label className="visually-hidden" htmlFor="post-subject">
              Post subject
            </label>
            <input
              className="post-subject-input"
              id="post-subject"
              maxLength={150}
              onChange={(event) => setPostSubject(event.target.value)}
              placeholder="Give your post a subject"
              required
              value={postSubject}
            />
            <label className="visually-hidden" htmlFor="post-body">
              Post body
            </label>
            <textarea
              id="post-body"
              maxLength={5000}
              onChange={(event) => setPostBody(event.target.value)}
              placeholder="Add some text (optional)"
              rows={4}
              value={postBody}
            />
            <div className="post-image-control">
              <label className="post-image-picker" htmlFor="post-image">
                Add an image
              </label>
              <input
                accept="image/jpeg,image/png,image/webp"
                className="visually-hidden"
                id="post-image"
                onChange={(event) =>
                  setPostImage(event.target.files?.[0] ?? null)
                }
                ref={postImageInput}
                type="file"
              />
              {postImage && (
                <>
                  <span className="post-image-filename">{postImage.name}</span>
                  <button
                    className="remove-post-image"
                    onClick={() => {
                      setPostImage(null);
                      if (postImageInput.current) {
                        postImageInput.current.value = "";
                      }
                    }}
                    type="button"
                  >
                    Remove
                  </button>
                </>
              )}
            </div>
            <div className="post-composer-footer">
              {postError ? (
                <p className="form-error post-error" role="alert">
                  {postError}
                </p>
              ) : (
                <span className="post-character-count">
                  Subject {postSubject.length}/150 · Text {postBody.length}/5000
                </span>
              )}
              <button
                className="primary-button publish-post-button"
                disabled={
                  creatingPost ||
                  postSubject.trim().length === 0 ||
                  (postBody.trim().length === 0 && !postImage)
                }
                type="submit"
              >
                {creatingPost ? "Publishing..." : "Publish post"}
              </button>
            </div>
          </form>
          )}

          {activeView === "feed" && (
          <>
          {feedError && (
            <p className="form-error feed-error" role="alert">
              {feedError}
            </p>
          )}
          {posts.length === 0 && loadingPosts && (
            <p className="feed-status" aria-live="polite">
              Loading posts...
            </p>
          )}
          {posts.length === 0 && !loadingPosts && !feedError && (
            <p className="feed-status">No posts yet. Be the first to share.</p>
          )}
          {posts.length > 0 && (
            <div className="recent-posts">
              <h3>Community feed</h3>
              {posts.map((post) => (
                <article className="recent-post" key={post.id}>
                  <div className="recent-post-avatar" aria-hidden="true">
                    {post.author.username.charAt(0).toUpperCase()}
                  </div>
                  <div className="recent-post-body">
                    <div className="recent-post-meta">
                      <strong>{post.author.username}</strong>
                      <time dateTime={post.createdAt}>
                        {new Date(post.createdAt).toLocaleString()}
                      </time>
                    </div>
                    <h4>{post.subject}</h4>
                    {post.body && <p>{post.body}</p>}
                    {post.imageUrl && isHttpImageUrl(post.imageUrl) && (
                      <img
                        alt="Image attached to post"
                        className="recent-post-image"
                        loading="lazy"
                        src={post.imageUrl}
                      />
                    )}
                    <div className="post-engagement" aria-label="Post engagement">
                      <span>
                        {post.likeCount}{" "}
                        {post.likeCount === 1 ? "like" : "likes"}
                      </span>
                      <span>
                        {post.commentCount}{" "}
                        {post.commentCount === 1 ? "comment" : "comments"}
                      </span>
                      <span
                        className={
                          post.likedByCurrentUser ? "liked-by-current-user" : ""
                        }
                      >
                        {post.likedByCurrentUser
                          ? "You liked this"
                          : "You haven't liked this"}
                      </span>
                      <button
                        aria-pressed={post.likedByCurrentUser}
                        className={`post-like-button${
                          post.likedByCurrentUser ? " is-liked" : ""
                        }`}
                        disabled={pendingLikePostIds.includes(post.id)}
                        onClick={() =>
                          void onSetPostLiked(
                            post.id,
                            !post.likedByCurrentUser,
                          )
                        }
                        type="button"
                      >
                        {pendingLikePostIds.includes(post.id)
                          ? "Updating..."
                          : post.likedByCurrentUser
                            ? "Unlike"
                            : "Like"}
                      </button>
                    </div>
                    {likeErrors[post.id] && (
                      <p className="form-error post-like-error" role="alert">
                        {likeErrors[post.id]}
                      </p>
                    )}
                    <PostComments
                      commentCount={post.commentCount}
                      currentUser={{
                        name: profile.name,
                        profileImageUrl: profile.profileImageUrl,
                      }}
                      onCommentCountChange={onCommentCountChange}
                      postId={post.id}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
          {posts.length > 0 && hasMorePosts && (
            <button
              className="load-more-posts"
              disabled={loadingPosts}
              onClick={onLoadMorePosts}
              type="button"
            >
              {loadingPosts ? "Loading..." : "Load more"}
            </button>
          )}
          {feedError && (
            <button
              className="load-more-posts"
              disabled={loadingPosts}
              onClick={onRetryPosts}
              type="button"
            >
              Retry
            </button>
          )}
          </>
          )}
        </section>

        {activeView === "profile" && (
          <p className="profile-footnote">
            Your profile is a small introduction to the people you meet here.
          </p>
        )}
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
  const [posts, setPosts] = useState<Post[]>([]);
  const [nextPostCursor, setNextPostCursor] = useState<string | null>(null);
  const [hasMorePosts, setHasMorePosts] = useState(false);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [feedError, setFeedError] = useState("");
  const [pendingLikePostIds, setPendingLikePostIds] = useState<string[]>([]);
  const [likeErrors, setLikeErrors] = useState<Record<string, string>>({});
  const [screen, setScreen] = useState<
    "loading" | "signup" | "signin" | "profile" | "error"
  >("loading");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadPosts = useCallback(async (cursor: string | null, append: boolean) => {
    setLoadingPosts(true);
    setFeedError("");
    try {
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
      const result = await requestJson<PostsPageResponse>(`/api/posts${query}`);
      setPosts((currentPosts) =>
        append
          ? [...currentPosts, ...result.posts]
          : result.posts,
      );
      setNextPostCursor(result.nextCursor);
      setHasMorePosts(result.nextCursor !== null);
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        setProfile(null);
        setPosts([]);
        setNextPostCursor(null);
        setHasMorePosts(false);
        setScreen("signin");
        setError("Your session expired. Please sign in again.");
      } else {
        setFeedError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to load posts.",
        );
      }
    } finally {
      setLoadingPosts(false);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      const result = await requestJson<ProfileResponse>("/api/profile/me");
      setProfile(result.profile);
      setError("");
      setScreen("profile");
      setPosts([]);
      setNextPostCursor(null);
      setHasMorePosts(false);
      await loadPosts(null, false);
    } catch (requestError) {
      setProfile(null);
      if (requestError instanceof ApiError && requestError.status === 401) {
        setError("");
        setPosts([]);
        setNextPostCursor(null);
        setHasMorePosts(false);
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
  }, [loadPosts]);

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

  async function handleSignUp(name: string, email: string, password: string) {
    setBusy(true);
    setError("");
    try {
      await requestJson<{ token: string }>("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({ username: name, email, password }),
      });
      await requestJson<{ token: string }>("/api/auth/signin", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      await loadProfile();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to create your account.",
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
      setPosts([]);
      setNextPostCursor(null);
      setHasMorePosts(false);
      setFeedError("");
      setScreen("signin");
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        setProfile(null);
        setPosts([]);
        setNextPostCursor(null);
        setHasMorePosts(false);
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
    return (
      <SignInForm
        busy={busy}
        error={error}
        onSubmit={handleSignIn}
        onSwitchToSignUp={() => {
          setError("");
          setScreen("signup");
        }}
      />
    );
  }

  if (screen === "signup") {
    return (
      <SignUpForm
        busy={busy}
        error={error}
        onSubmit={handleSignUp}
        onSwitchToSignIn={() => {
          setError("");
          setScreen("signin");
        }}
      />
    );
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
    return (
      <SignInForm
        busy={busy}
        error={error}
        onSubmit={handleSignIn}
        onSwitchToSignUp={() => {
          setError("");
          setScreen("signup");
        }}
      />
    );
  }

  async function handleSetPostLiked(postId: string, liked: boolean) {
    if (pendingLikePostIds.includes(postId)) {
      return;
    }

    const previousPost = posts.find((post) => post.id === postId);
    if (!previousPost) {
      return;
    }

    setPendingLikePostIds((current) => [...current, postId]);
    setLikeErrors((current) => {
      const next = { ...current };
      delete next[postId];
      return next;
    });
    setPosts((currentPosts) =>
      currentPosts.map((post) =>
        post.id === postId
          ? {
              ...post,
              likeCount: Math.max(
                0,
                post.likeCount + (liked ? 1 : -1),
              ),
              likedByCurrentUser: liked,
            }
          : post,
      ),
    );

    try {
      const result = await requestJson<PostLikeResponse>(
        `/api/posts/${encodeURIComponent(postId)}/like`,
        { method: liked ? "PUT" : "DELETE" },
      );
      setPosts((currentPosts) =>
        currentPosts.map((post) =>
          post.id === postId
            ? {
                ...post,
                likeCount: result.likeCount,
                likedByCurrentUser: result.likedByCurrentUser,
              }
            : post,
        ),
      );
    } catch (requestError) {
      setPosts((currentPosts) =>
        currentPosts.map((post) =>
          post.id === postId ? previousPost : post,
        ),
      );
      setLikeErrors((current) => ({
        ...current,
        [postId]:
          requestError instanceof Error
            ? requestError.message
            : "Unable to update your like.",
      }));
    } finally {
      setPendingLikePostIds((current) =>
        current.filter((pendingId) => pendingId !== postId),
      );
    }
  }

  return (
    <ProfileView
      error={error}
      feedError={feedError}
      hasMorePosts={hasMorePosts}
      likeErrors={likeErrors}
      loadingPosts={loadingPosts}
      onSetPostLiked={handleSetPostLiked}
      onCommentCountChange={(postId, commentCount) => {
        setPosts((currentPosts) =>
          currentPosts.map((post) =>
            post.id === postId ? { ...post, commentCount } : post,
          ),
        );
      }}
      pendingLikePostIds={pendingLikePostIds}
      posts={posts}
      onSignOut={() => void handleSignOut()}
      onSave={async (update) => {
        setBusy(true);
        try {
          const result = await requestJson<ProfileResponse>("/api/profile/me", {
            method: "PATCH",
            body: JSON.stringify(update),
          });
          setProfile(result.profile);
        } finally {
          setBusy(false);
        }
      }}
      profile={profile}
      signingOut={busy}
      saving={busy}
      creatingPost={busy}
      onLoadMorePosts={() => {
        if (nextPostCursor) {
          void loadPosts(nextPostCursor, true);
        }
      }}
      onRetryPosts={() =>
        void loadPosts(nextPostCursor, posts.length > 0 && nextPostCursor !== null)
      }
      onCreatePost={async (subject, body, image) => {
        setBusy(true);
        try {
          const form = new FormData();
          form.append("subject", subject);
          if (body.trim().length > 0) {
            form.append("body", body);
          }
          if (image) {
            form.append("image", image);
          }

          const result = await requestJson<PostResponse>("/api/posts", {
            method: "POST",
            body: form,
          });
          setPosts((currentPosts) => [result.post, ...currentPosts]);
        } finally {
          setBusy(false);
        }
      }}
      onUploadImage={async (image) => {
        setBusy(true);
        try {
          const formData = new FormData();
          formData.append("image", image);
          const result = await requestJson<ProfileResponse>(
            "/api/profile/me/image",
            { method: "POST", body: formData },
          );
          setProfile(result.profile);
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
