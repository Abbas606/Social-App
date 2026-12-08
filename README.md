# Social app API

## Setup

1. Install Node.js and PostgreSQL.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` to your PostgreSQL database.
3. Replace `JWT_SECRET` with a random secret of at least 32 characters and set
   `JWT_EXPIRES_IN_SECONDS` to the desired positive lifetime in seconds.
4. Install dependencies with `npm install`.
5. Create the database tables with `npm run db:migrate -- --name init`.
6. Start the development server with `npm run dev`.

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
cookie, and returns `200`. The frontend must also discard the token returned
by signup/signin from its in-memory state or storage after sign-out succeeds.

All endpoints except `POST /api/auth/signup`, `POST /api/auth/signin`, and
`GET`/`HEAD /health` require a valid token. The `authenticate` middleware from
`src/middleware/authenticate.ts` accepts a Bearer token from the
`Authorization` header, or the `accessToken` cookie if that header is absent.
If both are present, the header takes precedence. Missing, invalid, and expired
tokens return `401`. Verified user IDs are available as
`res.locals.auth.userId`.
