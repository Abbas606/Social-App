<!-- The repository root brings together the API, frontend, and database setup documentation. -->
# Social app API

Detailed project structure, data model, API, authentication, and configuration
documentation is available in [`docs/`](docs/README.md).

## Setup

### Run the complete app with Docker

Install Docker with the Compose plugin, then run from the repository root:

```sh
cp .env.example .env
docker compose up --build
```

In PowerShell, use `Copy-Item .env.example .env` for the first command. Open
<http://localhost:8080> when the frontend service is healthy. Compose starts
PostgreSQL, applies migrations and upserts demo users, posts, likes, and
comments automatically, then starts the API and frontend. There is no separate
database setup step.

The database and uploaded profile/post images use named volumes and survive
`docker compose down`. `docker compose down -v` removes those volumes and
permanently deletes their data. The example credentials and JWT secret are
for local development only; replace them before exposing the app to a network.
Seeded users share the password in `DEMO_USER_PASSWORD`; the example value is
`local-demo-password-change-me`. Their emails end in `@example.test`.

The API and frontend use pinned Node and Alpine image digests with multi-stage
builds. The PostgreSQL image uses a pinned base and a freshly built, pinned
Gosu release. The frontend serves the built app and proxies API and upload
traffic to the backend on the private Compose network.

### Run services directly for development

For non-Docker development, install Node.js and PostgreSQL, set
`DATABASE_URL` to your local database, and set `FRONTEND_ORIGIN` to the
frontend's exact HTTP(S) origin (for example, `http://localhost:5173`). Install
dependencies with `npm install`, apply migrations with
`npm run db:migrate -- --name init`, and start the API with `npm run dev`.
In another terminal, run `npm install` and `npm run dev` from `client/`.
Set `DEMO_USER_PASSWORD` in `.env`, then run `npm run db:seed` to upsert the
demo dataset whenever you need it.

The API listens on port `3000` by default. `GET /health` (and `HEAD /health`)
is public; `GET` returns `200` with `{ "status": "ok" }`.
`POST /api/auth/signup` accepts:

```json
{
  "username": "sample_user",
  "email": "user@example.com",
  "password": "a-secure-password"
}
```

On success it returns `201` with the created user and a JWT whose lifetime is
configured by `JWT_EXPIRES_IN_SECONDS`. Usernames and email addresses are
normalized to lowercase. PostgreSQL's
`citext` type enforces email uniqueness without regard to case at the database
level. Duplicate usernames or email addresses return `409`; invalid signup
details return `400`.

`POST /api/auth/signin` accepts an email and password. On success it returns
`200` with the public user fields and a JWT. The token's `sub` claim contains
the user ID and its `exp` claim contains the expiry time. The same token is set
in an `HttpOnly` `accessToken` cookie whose lifetime matches the JWT; the
cookie uses `Secure` in production and `SameSite=Lax`. Invalid credentials
return `401`; invalid sign-in details return `400`.

`POST /api/auth/signout` requires a valid token, clears the `accessToken`
cookie, and returns `200`. The frontend does not persist the response-body
token; on successful sign-out it clears its local profile state and returns to
the sign-in screen.

`GET /api/profile/me` returns the signed-in user's `name`, `email`, `bio`, and
`profileImageUrl`. The profile name is the signup username. Authenticated
`PATCH /api/profile/me` accepts `name`, `bio`, and `profileImageUrl`; name is
required for every profile and must be 3–100 letters, numbers, or underscores.
Bio is limited to 300 characters. Send `null` to clear the bio or image URL.
Email is read-only and is rejected if included in the update request. Duplicate
names return `409`; invalid profile data returns `400`.

`POST /api/profile/me/image` accepts an authenticated multipart upload in the
`image` field. JPEG, PNG, and WebP files up to 5 MB are supported. Images are
decoded and checked on the server (not trusted based on the browser-supplied
MIME type), auto-oriented, resized, and stored as WebP under
`UPLOAD_DIR/profile-images` (default `./uploads/profile-images`). They are
served through the authenticated `/uploads/profile-images/...` path. The
database stores only this file path in `profileImageUrl`; image bytes stay on
the filesystem and are never written to PostgreSQL. The server generates a
random filename for every upload; the client-provided filename is never used
to construct a storage path.
Uploading another image replaces the profile's image and removes its previous
local upload. Unsupported or invalid images return `400`; files larger than
5 MB return `413`.

The profile API returns this relative image path for the frontend to use
directly as an `<img>` source. Vite proxies `/uploads` to the API during
development; in deployment, route `/uploads` through the same authenticated
origin as the frontend so the browser can send its sign-in cookie.

Profile updates and image uploads may also target `/api/profile/:userId` and
`/api/profile/:userId/image`. The authenticated user ID must match the target;
attempts to edit another user's profile return `403`.
Requests targeting a valid but nonexistent user or post ID return `404`.

`POST /api/posts` lets an authenticated user publish a post with a required
`subject` (trimmed, at most 150 characters) and optional `body` text (trimmed,
at most 5000 characters) and one optional `image`. Send image posts as
`multipart/form-data`. At least text or an image must be provided. Images must
be JPEG, PNG, or WebP up to 5 MB; they are validated and normalized on the
server, stored under a generated filename in `UPLOAD_DIR/post-images`, and
served at `/uploads/post-images/...`. The database stores only the image URL
reference. The author is always taken from the verified token, not request
data. Successful creation returns `201` with the post. `GET
/api/posts/:postId` reads one post. `PATCH /api/posts/:postId` edits only the
authenticated user's post; it accepts optional `subject`, `body`, `removeImage`
and an optional replacement `image`. `DELETE /api/posts/:postId` deletes only
the authenticated user's post and cascades its likes and comments.

`GET /api/posts` returns the authenticated feed newest-first, with 20 posts per
page by default. Pass `limit` (1–50) to change the page size and the returned
`nextCursor` post ID as `cursor` to fetch the next page. The response contains
`posts` and `nextCursor`; a `null` cursor means the feed has no more pages.
Each post includes like and comment counts and whether the current user liked
it.

Authenticated users can add or remove their like with `PUT
/api/posts/:postId/like` and `DELETE /api/posts/:postId/like`. Both operations
are idempotent and return the updated like count and current user's liked
state.

Authenticated users can add a comment with `POST
/api/posts/:postId/comments`, sending a required `body` of trimmed text up to
1000 characters. `GET /api/posts/:postId/comments` returns comments oldest
first, 20 per page by default, with optional `limit` (1–50) and `cursor`
parameters. Comments are loaded when opened, and newly posted comments appear
immediately without reloading. The author can edit a comment with `PATCH
/api/posts/:postId/comments/:commentId` or delete it with `DELETE` on that
path. Other users cannot modify it.

Authenticated users can read another user's public profile with
`GET /api/profile/:userId`; private fields such as email and password hash are
never included. `DELETE /api/profile/me` permanently deletes the current
account and cascades its posts, likes, and comments.

All endpoints except `POST /api/auth/signup`, `POST /api/auth/signin`, and
`GET`/`HEAD /health` require a valid token. The `authenticate` middleware from
`src/middleware/authenticate.ts` accepts a Bearer token from the
`Authorization` header, or the `accessToken` cookie if that header is absent.
If both are present, the header takes precedence. Missing, invalid, and expired
tokens return `401`. Verified user IDs are available as
`res.locals.auth.userId`.

Every error response uses the same JSON shape:
`{ "error": "Human-readable summary.", "details": [] }`. `details` always
exists; it contains `{ "field": "...", "message": "..." }` entries for
field-specific validation failures and is empty when there are no field
details. This applies to authentication, validation, upload, not-found,
conflict, and server errors. Invalid fields return `400`; image files over
5 MB continue to return `413`.

## Frontend

The React + TypeScript frontend lives in `client/`. Run the API with `npm run
dev` from the project root, then in another terminal run `npm install` and
`npm run dev` from `client/`. Open the Vite URL shown in the terminal. The
frontend provides sign-up and sign-in screens; after signing in, navigation
switches between the community feed, post creation, and profile screens. New
accounts are signed in automatically. The frontend checks the signed-in
profile before rendering protected screens and shows sign-in when the session
is missing or expired. Authentication uses the HttpOnly cookie; the frontend
does not persist the response-body token in browser storage.
Signed-in users can edit their name and bio, upload/replace/remove their
profile image, and see their email as read-only. Data-backed views show
loading, empty, and error/retry states for the profile, feed, and comments.

## Q&A (problems and their solutions)

Problem 1: error related to not having the latest types
Solution !: use "npx prisma generate" in terminal to update and resolve

Problem 2: warnings about related to Dockerfile images having high/critical vulnerabilities
Solution 2: Docker Compose to patch the vulverabilities (unresolved, does not affect the exercise)