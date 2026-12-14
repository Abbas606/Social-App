# API reference

The API returns JSON unless an endpoint serves an uploaded image. All API
errors use this shape:

```json
{
  "error": "Human-readable summary.",
  "details": [
    { "field": "body.email", "message": "Invalid email address." }
  ]
}
```

`details` is always present and is an empty array when there are no field
errors. Malformed JSON and field validation failures return `400`; request
bodies larger than the 10 KB JSON parser limit return `413`; unknown routes
return `404`; unhandled failures return `500`. These shared errors apply in
addition to endpoint-specific errors listed below.

All routes require authentication except `GET`/`HEAD /health`,
`POST /api/auth/signup`, and `POST /api/auth/signin`. See
[Authentication](authentication.md) for accepted token transports.

## Health

| Method and path | Auth | Request | Success response | Error codes |
| --- | --- | --- | --- | --- |
| `GET /health` | Public | No body. | `200` `{ "status": "ok" }` | `500` on an unexpected server error. |
| `HEAD /health` | Public | No body. | `200`, no response body. | `500` on an unexpected server error. |

## Authentication

| Method and path | Auth | Request | Success response | Error codes |
| --- | --- | --- | --- | --- |
| `POST /api/auth/signup` | Public | JSON `{ "username": "sample_user", "email": "user@example.com", "password": "a-secure-password" }`. Username is trimmed/lowercased, 3–100 characters, letters/numbers/underscore. Email is trimmed/lowercased and must be valid. Password is 8–72 characters and at most 72 UTF-8 bytes. | `201` `{ "user": { "id", "username", "email", "createdAt" }, "token": "..." }`. | `400` invalid fields/body; `409` username or email already registered; `500` unexpected server error. |
| `POST /api/auth/signin` | Public | JSON `{ "email": "user@example.com", "password": "a-secure-password" }`. | `200` `{ "user": { "id", "username", "email", "createdAt" }, "token": "..." }`; sets the `accessToken` cookie. | `400` invalid fields/body; `401` invalid credentials; `500` unexpected server error. |
| `POST /api/auth/signout` | Required | No body. | `200` `{ "message": "Signed out." }`; clears the `accessToken` cookie. | `401` missing, invalid, or expired token; `500` unexpected server error. |

## Profile

The profile response shape is `{ "profile": { "name", "email", "bio",
"profileImageUrl" } }`. `bio` and `profileImageUrl` may be `null`.

| Method and path | Auth | Request | Success response | Error codes |
| --- | --- | --- | --- | --- |
| `GET /api/profile/me` | Required | No body. | `200` profile object. | `401` unauthenticated; `404` profile no longer exists; `500` unexpected error. |
| `PATCH /api/profile/me` | Required | JSON with at least one of `name`, `bio`, `profileImageUrl`. `name`: 3–100 letters/numbers/underscore. `bio`: at most 300 characters or `null`. `profileImageUrl`: HTTP(S) URL or `null`. Unknown fields (including `email`) are rejected. | `200` updated profile object. | `400` invalid fields/body; `401` unauthenticated; `409` duplicate name; `404` profile missing; `500` unexpected error. |
| `PATCH /api/profile/:userId` | Required; target must be current user | Same JSON as `PATCH /api/profile/me`; `userId` is a UUID. | `200` updated profile object. | `400` invalid ID/body; `401` unauthenticated; `403` target is another user; `404` profile missing; `409` duplicate name; `500` unexpected error. |
| `POST /api/profile/me/image` | Required | `multipart/form-data` with one `image` file (JPEG, PNG, or WebP), up to 5 MB. | `200` updated profile object, including the generated `profileImageUrl`. | `400` missing, unsupported, or invalid image; `401` unauthenticated; `404` profile missing; `413` file over 5 MB; `500` unexpected error. |
| `POST /api/profile/:userId/image` | Required; target must be current user | Same multipart upload as `/api/profile/me/image`; `userId` is a UUID. | `200` updated profile object. | `400` invalid ID or image; `401` unauthenticated; `403` target is another user; `404` profile missing; `413` file over 5 MB; `500` unexpected error. |
| `GET /api/profile/:userId` | Required | `userId` UUID. | `200` `{ "profile": { "name", "bio", "profileImageUrl", "createdAt" } }`; private email is not returned. | `400` invalid ID; `401` unauthenticated; `404` profile missing; `500` unexpected error. |
| `DELETE /api/profile/me` | Required; current user only | No body. Permanently deletes the account and cascades its posts and interactions. | `200` `{ "message": "Account deleted." }`; clears the access-token cookie. | `401` unauthenticated; `404` profile missing; `500` unexpected error. |

Uploaded profile images are normalized to WebP and stored under
`UPLOAD_DIR/profile-images`. The server generates filenames; clients do not
choose storage paths.

## Posts, likes, and comments

### Feed and post creation

| Method and path | Auth | Request | Success response | Error codes |
| --- | --- | --- | --- | --- |
| `GET /api/posts` | Required | Optional query: `limit` integer 1–50 (default 20), `cursor` post UUID. | `200` `{ "posts": [...], "nextCursor": "uuid-or-null" }`. Each post includes `id`, `subject`, `body`, `imageUrl`, `createdAt`, `author: { "username" }`, `likeCount`, `commentCount`, and `likedByCurrentUser`. Posts are newest-first. | `400` invalid query; `401` unauthenticated; `404` cursor post missing; `500` unexpected error. |
| `GET /api/posts/:postId` | Required | `postId` UUID. | `200` `{ "post": { "id", "subject", "body", "imageUrl", "createdAt", "updatedAt", "author", "likeCount", "commentCount", "likedByCurrentUser" } }`. | `400` invalid ID; `401` unauthenticated; `404` post missing; `500` unexpected error. |
| `POST /api/posts` | Required | JSON or multipart form fields `subject` (required, trimmed, 1–150 characters), optional `body` (trimmed, at most 5000 characters), and optional `image` (JPEG/PNG/WebP, at most 5 MB). At least non-empty text or an image is required. | `201` `{ "post": { "id", "subject", "body", "imageUrl", "createdAt", "author": { "username" }, "likeCount": 0, "commentCount": 0, "likedByCurrentUser": false } }`. | `400` invalid fields/image; `401` unauthenticated; `404` author user missing; `413` image over 5 MB; `500` unexpected error. |
| `PATCH /api/posts/:postId` | Required; post author only | JSON or multipart form; optional `subject` (1–150 chars), `body` (up to 5000 chars or `null`), `removeImage` (`true` to clear the current image), and/or replacement `image`. At least one field is required; a post must retain text or an image. | `200` `{ "post": { "id", "subject", "body", "imageUrl", "createdAt", "updatedAt", "author", "likeCount", "commentCount", "likedByCurrentUser" } }`. | `400` invalid fields/image; `401` unauthenticated; `403` not the author; `404` post missing; `413` image over 5 MB; `500` unexpected error. |
| `DELETE /api/posts/:postId` | Required; post author only | `postId` UUID. Deletes the post, its likes/comments, and any locally stored image. | `200` `{ "postId": "uuid", "deleted": true }`. | `400` invalid ID; `401` unauthenticated; `403` not the author; `404` post missing; `500` unexpected error. |

Post images are normalized to WebP and stored under
`UPLOAD_DIR/post-images`; the database contains only the generated image URL.

### Comments

| Method and path | Auth | Request | Success response | Error codes |
| --- | --- | --- | --- | --- |
| `GET /api/posts/:postId/comments` | Required | `postId` UUID; optional query `limit` integer 1–50 (default 20), `cursor` comment UUID. | `200` `{ "comments": [...], "nextCursor": "uuid-or-null" }`. Each comment includes `id`, `body`, `createdAt`, and `user: { "username", "profileImageUrl" }`. Results are oldest-first. | `400` invalid post ID/query; `401` unauthenticated; `404` post missing; `500` unexpected error. |
| `POST /api/posts/:postId/comments` | Required | JSON `{ "body": "Comment text" }`; trimmed text is required and limited to 1000 characters. | `201` `{ "comment": { "id", "body", "createdAt", "user": { "username", "profileImageUrl" } }, "commentCount": 1 }`. | `400` invalid post ID/body; `401` unauthenticated; `404` post or user missing; `500` unexpected error. |
| `PATCH /api/posts/:postId/comments/:commentId` | Required; comment author only | JSON `{ "body": "Updated comment" }`; trimmed text is required and limited to 1000 characters. | `200` `{ "comment": { "id", "body", "createdAt", "user": { "username", "profileImageUrl" } } }`. | `400` invalid IDs/body; `401` unauthenticated; `403` not the author; `404` comment missing or not on this post; `500` unexpected error. |
| `DELETE /api/posts/:postId/comments/:commentId` | Required; comment author only | Both IDs must be UUIDs. | `200` `{ "commentId": "uuid", "commentCount": 0, "deleted": true }`. | `400` invalid IDs; `401` unauthenticated; `403` not the author; `404` comment missing or not on this post; `500` unexpected error. |

### Likes

| Method and path | Auth | Request | Success response | Error codes |
| --- | --- | --- | --- | --- |
| `PUT /api/posts/:postId/like` | Required | `postId` UUID; no body. | `200` `{ "postId": "uuid", "likeCount": 1, "likedByCurrentUser": true }`. Idempotent. | `400` invalid post ID; `401` unauthenticated; `404` post or user missing; `500` unexpected error. |
| `DELETE /api/posts/:postId/like` | Required | `postId` UUID; no body. | `200` `{ "postId": "uuid", "likeCount": 0, "likedByCurrentUser": false }`. Idempotent. | `400` invalid post ID; `401` unauthenticated; `404` post or user missing; `500` unexpected error. |

## Uploaded image resources

| Method and path | Auth | Request | Success response | Error codes |
| --- | --- | --- | --- | --- |
| `GET` / `HEAD /uploads/profile-images/:filename` | Required | No body. | `200` image bytes for GET (WebP for uploads created by this API); HEAD returns headers without a body. | `401` unauthenticated; `404` file missing; `500` unexpected error. |
| `GET` / `HEAD /uploads/post-images/:filename` | Required | No body. | `200` image bytes for GET (WebP for uploads created by this API); HEAD returns headers without a body. | `401` unauthenticated; `404` file missing; `500` unexpected error. |

These paths are served from the configured upload directory. The API sets
`X-Content-Type-Options: nosniff` and private cache headers.

## Cross-origin requests

Credentialed CORS permits only the exact `FRONTEND_ORIGIN`. A browser request
with a different `Origin` receives `403`. Valid preflight requests receive
`204`; allowed methods are `GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS`, and
allowed request headers are `Authorization` and `Content-Type`.
