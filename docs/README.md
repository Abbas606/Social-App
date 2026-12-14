# Developer documentation

These documents describe the implementation in this repository:

- [Project structure and data model](#project-structure)
- [API reference](api.md)
- [Authentication](authentication.md)
- [Environment variables](#environment-variables)

When a pull request changes routes, authentication, environment configuration,
or the Prisma schema, update the matching documentation in that same pull
request.

## Project structure

Each listed directory has one line describing its purpose. Generated folders
(`node_modules/`, `dist/`, and runtime uploads) are excluded.

```text
.
├── client/ — React and TypeScript frontend project.
│   ├── Dockerfile — Multi-stage build for the static frontend image.
│   ├── nginx.conf — Serves the frontend and reverse-proxies API and uploads.
│   ├── public/ — Static browser assets such as the favicon and fallback avatar.
│   └── src/ — Frontend application entry points, screens, and styles.
├── database/ — Custom PostgreSQL image with updated runtime packages.
│   ├── .dockerignore — Restricts the database image build context.
│   └── Dockerfile — Builds the pinned Gosu source with a patched Go toolchain.
├── docs/ — Developer guides for the structure, data model, API, authentication, and configuration.
├── compose.yaml — Runs PostgreSQL, migrations/seed, API, and frontend services.
├── Dockerfile — Multi-stage API build with production and migration targets.
├── prisma/ — Prisma schema and PostgreSQL migration history.
│   ├── seed.cjs — Idempotently upserts the demo users, posts, likes, and comments.
│   └── migrations/ — Ordered SQL migrations applied to the database.
│       ├── 20261208185300_init/ — Creates the User table and case-insensitive email support.
│       ├── 20261209143000_create_posts/ — Creates the initial Post table and author relation.
│       ├── 20261209150000_add_post_subject/ — Adds a required subject and migrates existing post content.
│       ├── 20261209151300_make_post_body_optional_add_image/ — Makes post text optional and adds image references.
│       ├── 20261209152100_increase_post_body_limit/ — Raises the maximum stored post body length.
│       ├── 20261209153700_add_post_feed_index/ — Adds an index for chronological feed pagination.
│       ├── 20261209162200_add_post_likes/ — Creates the PostLike table and its user/post relations.
│       └── 20261210132500_add_post_comments/ — Creates the PostComment table and its user/post relations.
└── src/ — Express API application and runtime.
    ├── lib/ — Shared API helpers for persistence, validation, errors, and image storage.
    ├── middleware/ — Request handlers for authentication and CORS policy.
    └── routes/ — Authentication, profile, post, like, and comment endpoints.
```

## Data model

The PostgreSQL schema is defined in [`prisma/schema.prisma`](../prisma/schema.prisma).
UUID fields use PostgreSQL `UUID`; timestamps are PostgreSQL `TIMESTAMP(3)`.
Prisma `String?` fields are nullable. Image bytes are stored on disk; the
database stores their URL/path references.

### `User`

| Field | Type | Constraints and meaning |
| --- | --- | --- |
| `id` | UUID | Primary key, generated UUID. |
| `username` | String | Required and unique; used as the public profile name. |
| `email` | `CITEXT` | Required and unique case-insensitively. |
| `bio` | String, nullable | Optional profile biography. |
| `profileImageUrl` | String, nullable | Optional URL/path for the profile image. |
| `passwordHash` | String | Required bcrypt password hash; plaintext passwords are not stored. |
| `createdAt` | DateTime | Required, defaults to the current time. |
| `updatedAt` | DateTime | Required, automatically updated by Prisma. |

Relations: one user has many `Post`, `PostLike`, and `PostComment` records.
Deleting a user cascades to their posts, likes, and comments.

### `Post`

| Field | Type | Constraints and meaning |
| --- | --- | --- |
| `id` | UUID | Primary key, generated UUID. |
| `subject` | `VARCHAR(150)` | Required post subject. |
| `body` | `VARCHAR(5000)`, nullable | Optional text; an image-only post may omit it. |
| `imageUrl` | String, nullable | Optional URL/path for the post image. |
| `authorId` | UUID | Required foreign key to `User.id`. |
| `createdAt` | DateTime | Required, defaults to the current time. |
| `updatedAt` | DateTime | Required, automatically updated by Prisma. |

Relations: each post belongs to one author and has many likes and comments.
Deleting its author cascades to the post; deleting a post cascades to its
likes and comments. Indexes support author timelines and chronological feed
pagination.

### `PostLike`

| Field | Type | Constraints and meaning |
| --- | --- | --- |
| `userId` | UUID | Foreign key to `User.id`; part of the composite primary key. |
| `postId` | UUID | Foreign key to `Post.id`; part of the composite primary key. |
| `createdAt` | DateTime | Required, defaults to the current time. |

Relations: each like belongs to one user and one post. The composite primary
key `(userId, postId)` guarantees that a user can like a post at most once.
Deleting either related user or post cascades to the like.

### `PostComment`

| Field | Type | Constraints and meaning |
| --- | --- | --- |
| `id` | UUID | Primary key, generated UUID. |
| `body` | `VARCHAR(1000)` | Required comment text. |
| `userId` | UUID | Required foreign key to `User.id`. |
| `postId` | UUID | Required foreign key to `Post.id`. |
| `createdAt` | DateTime | Required, defaults to the current time. |

Relations: each comment belongs to one user and one post. Deleting either
related user or post cascades to the comment. The `(postId, createdAt, id)`
index supports oldest-first comment pagination.

## Environment variables

Copy `.env.example` to `.env` and set values for the local environment.

| Name | Required | Purpose | Example |
| --- | --- | --- | --- |
| `POSTGRES_USER` | No | PostgreSQL initial superuser/database owner for the Compose database. | `social_app` |
| `POSTGRES_PASSWORD` | Yes for Compose | Password used by the PostgreSQL container; keep it consistent with `DATABASE_URL`. | `local-social-app-password` |
| `POSTGRES_DB` | No | Database created by the PostgreSQL container. | `social_app` |
| `DATABASE_URL` | Yes | PostgreSQL connection string used by Prisma. The Compose example uses `db` as the service hostname. | `postgresql://social_app:local-social-app-password@db:5432/social_app?schema=public` |
| `JWT_SECRET` | Yes | Secret used to sign and verify JWTs; must be at least 32 characters. | `local-only-change-before-network-exposure-please` |
| `JWT_EXPIRES_IN_SECONDS` | Yes | Positive, safe-integer token lifetime in seconds. | `3600` |
| `FRONTEND_ORIGIN` | Yes | Exact frontend HTTP(S) origin allowed by credentialed CORS; no path or trailing slash. | `http://localhost:8080` |
| `UPLOAD_DIR` | No | Root directory for uploaded images; in Compose it is mounted to the persistent `uploaded_images` volume. | `/app/uploads` |
| `DEMO_USER_PASSWORD` | Yes for seeding | Password assigned to newly created demo accounts; use a unique value outside local development. | `local-demo-password-change-me` |
| `PORT` | No | API listening port. | `3000` (default) |
| `NODE_ENV` | No | Set to `production` to enable the `Secure` attribute on the authentication cookie. | `development` |

The API fails during startup if a required JWT/CORS value is missing or
invalid. `DATABASE_URL` is consumed by Prisma when it connects to PostgreSQL.
Compose waits for PostgreSQL health, runs `prisma migrate deploy` and
`prisma/seed.cjs` in the migration service, and only then starts the API. The
seed creates four accounts, five posts, ten likes, and six comments using fixed
IDs and upserts, so rerunning it adds no duplicates and leaves existing seeded
records unchanged. All seeded users share `DEMO_USER_PASSWORD`; their emails
are `maya@example.test`, `river@example.test`, `jules@example.test`, and
`alex@example.test`. Run `npm run db:seed` to seed manually. This dataset and
the example password are for development; replace the password before
network-facing deployments.
The `postgres_data` and `uploaded_images` named volumes survive `docker compose
down`; remove them explicitly with `docker compose down -v` to erase stored
data.
