# Authentication

The API uses signed JSON Web Tokens (JWTs) and bcrypt password hashes.
Authentication routes are defined in `src/routes/auth.routes.ts`; token
verification is performed by `src/middleware/authenticate.ts`.

## Signup and token issuance

`POST /api/auth/signup` validates and normalizes the username and email,
hashes the password with bcrypt (12 rounds), and creates the user. It returns
`201` with the public user fields and a signed JWT in the JSON `token` field.
Signup does not set the authentication cookie.

`POST /api/auth/signin` finds the user by case-insensitive email and verifies
the supplied password against the stored bcrypt hash. On success, the API
signs a JWT with:

- `sub`: the user's UUID.
- `exp`: expiration derived from `JWT_EXPIRES_IN_SECONDS`.
- `HS256`: the only accepted signing algorithm.

The response includes the public user fields and token, and also sets the same
token in the `accessToken` cookie.

## Sending and checking a token

Every request except `GET`/`HEAD /health`, `POST /api/auth/signup`, and
`POST /api/auth/signin` requires authentication. The frontend uses the
HttpOnly cookie and sends cross-origin requests with credentials enabled.

The middleware accepts either:

1. `Authorization: Bearer <token>`, or
2. The `accessToken` cookie when the Authorization header is absent.

If the Authorization header is present, it takes precedence—even if malformed;
the middleware does not fall back to the cookie. The cookie is `HttpOnly`,
uses `SameSite=Lax`, has a path of `/`, and uses `Secure` when `NODE_ENV` is
`production`. Its `Max-Age` matches the JWT lifetime.

The middleware verifies the signature and expiry using `JWT_SECRET` and
accepts only `HS256`. On success, it makes the token subject available as
`res.locals.auth.userId` to route handlers. Missing, malformed, invalid, and
expired tokens return `401` in the standard API error shape.

## Clearing a token

`POST /api/auth/signout` is authenticated. It clears the `accessToken` cookie
using the same cookie path and security options, then returns `200` with
`{ "message": "Signed out." }`. The client also clears its in-memory profile
state. JWTs are stateless, so clearing the cookie does not revoke a token that
has already been copied elsewhere; it remains valid until it expires.
