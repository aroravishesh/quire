# API

All paths start with `/api`. Everything except signing up, signing in and the health check needs a session cookie.

Errors look the same everywhere: `code` is for programs, `message` is for people.

```json
{ "error": { "code": "FORBIDDEN", "message": "Only the owner can do this." } }
```

| Status | Meaning |
|---|---|
| 400 | The request is not valid |
| 401 | Not signed in |
| 403 | You have access, but not enough |
| 404 | It does not exist, or you have no access |
| 409 | It changed, is locked or is in the trash |
| 413 | Too large |
| 429 | Too many attempts; try later |

## Sign-in and people

| Request | Does |
|---|---|
| `POST /auth/signup` | Creates an account with `name`, `email` and `password`, and signs in |
| `POST /auth/login` | Signs in with `email` and `password` |
| `POST /auth/logout` | Signs out here |
| `POST /auth/logout-everywhere` | Signs out on every device |
| `GET /auth/me` | Who is signed in |
| `GET /auth/people` | Suggestions for sharing: demo people, and people you already share with |
| `GET /auth/notifications` | The latest 30 |
| `POST /auth/notifications/read` | Marks them all as read |

## Documents

| Request | Needs | Does |
|---|---|---|
| `GET /documents?view=&q=&sort=&page=` | | Lists 50 at a time. `view`: `all`, `owned`, `shared`, `starred`, `trash`. `sort`: `recent`, `title` |
| `GET /documents/overview` | | The numbers on the library page |
| `POST /documents` | | Creates one, with an optional `title` and `content` |
| `POST /documents/import` | | Turns a `file` into a new document |
| `POST /documents/convert` | | Turns a `file` into content, without saving it |
| `GET /documents/:id` | view | Opens it |
| `POST /documents/:id/sync` | view; edit to send `steps` | Sends operations and gets the ones missed, with who is here |
| `PUT /documents/:id/content` | edit | Replaces everything, if `baseRevision` is the latest |
| `PATCH /documents/:id/title` | edit | Renames it |
| `PUT /documents/:id/status` | edit; owner to approve or reopen | Sets `draft`, `review` or `approved` |
| `PUT /documents/:id/star` | view | Stars it for you only |
| `POST /documents/:id/copy` | view | Makes your own copy |
| `DELETE /documents/:id` | owner | Moves it to the trash |
| `POST /documents/:id/restore` | owner | Takes it out of the trash |
| `DELETE /documents/:id/permanent` | owner | Deletes it for good, if it is in the trash |

## Access

| Request | Needs | Does |
|---|---|---|
| `PUT /documents/:id/shares` | owner | Shares with an `email` as `viewer`, `commenter` or `editor`, with an optional `expiresAt` |
| `DELETE /documents/:id/shares/:userId` | owner, or that person | Removes access |
| `PUT /documents/:id/owner` | owner | Hands it to someone who has access |

## Comments, activity and history

| Request | Needs | Does |
|---|---|---|
| `GET /documents/:id/comments` | view | All threads |
| `POST /documents/:id/comments` | comment | Adds a `body`, with an optional `quote` or `parent` |
| `PUT /documents/:id/comments/:commentId/resolved` | comment | Resolves or reopens a thread |
| `DELETE /documents/:id/comments/:commentId` | author or owner | Deletes it |
| `GET /documents/:id/activity` | edit | The latest 100 entries |
| `GET /documents/:id/activity.csv` | edit | The whole log |
| `GET /documents/:id/versions` | edit | Earlier versions |
| `GET /documents/:id/versions/:versionId` | edit | One of them |
| `POST /documents/:id/versions/:versionId/restore` | edit | Brings it back |
