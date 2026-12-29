<h1 align="center">Quire</h1>
<p align="center">A document editor where a team writes, comments and approves on the same page.</p>

![The library, with recent documents and an animated 3D scene](docs/screenshots/02-library.png)

## What it does

| | |
|---|---|
| **Write together** | Several people type in one document at once. Their changes are merged, and you see each person's cursor. |
| **Format** | Headings, bold, italic, underline, highlights, alignment, links, lists, checklists, tables, quotes and code. |
| **Import and export** | Bring in Word, Markdown and text files up to 4 MB. Save as Markdown or PDF. |
| **Share** | Give each person view, comment or edit access, with an end date if you want one. |
| **Comment** | Comment on selected words, reply and resolve. |
| **Approve** | Move a document from draft to review to approved. Approved documents are locked. |
| **Trace** | See who did what, download the log, and restore any earlier version. |
| **Find** | Press `Ctrl K` to jump to a document or run a command. |

## Screenshots

| Typing together | Comments |
|---|---|
| ![Two people typing in one document](docs/screenshots/08-typing-together.png) | ![A comment thread beside the text](docs/screenshots/05-comments.png) |
| **Approved and locked, with the activity log** | **Sharing with an end date** |
| ![An approved document](docs/screenshots/06-approved-activity.png) | ![The share dialog](docs/screenshots/04-share.png) |
| **Version history** | **Quick search** |
| ![Looking at an earlier version](docs/screenshots/09-history.png) | ![Quick search](docs/screenshots/07-quick-search.png) |
| **Dark theme** | **Create an account** |
| ![The editor in dark theme](docs/screenshots/11-dark.png) | ![The sign-up page](docs/screenshots/12-sign-up.png) |

## Run it

You need Node.js 22 or newer. You do not need to install MongoDB.

```bash
npm install
npm run setup   # installs the API and the web app
npm run dev     # API on 4100, web app on 3100
```

Open <http://localhost:3100>. The first run downloads a MongoDB program into `backend/.data`, about 880 MB on Windows and much less on macOS and Linux. Your documents stay there between runs.

To use your own MongoDB instead, run `docker compose up -d` or start any server, put its address in `backend/.env` as `MONGODB_URI`, and run `npm --prefix backend run seed`.

### Accounts

Create your own account from the sign-in page, or look around as one of three demo people. The sign-in page has a button for each. The password for all three is `quire-demo`.

| Person | Email | "Q1 launch plan" |
|---|---|---|
| Maya Chen | maya@quire.demo | Owns it |
| Arjun Rao | arjun@quire.demo | Can edit it |
| Lena Fischer | lena@quire.demo | Can comment on it |

Sign in as Maya in one window and Arjun in a private window, open the plan in both, and type.

## Check it

```bash
npm test        # API tests on a real MongoDB, and merging tests
npm run check   # lint, types and production build
```

## Settings

| Name | Where | What for |
|---|---|---|
| `MONGODB_URI` | API | Database address. Required in production. |
| `JWT_SECRET` | API | Signs sessions. Required in production. Use a long random value. |
| `API_URL` | Web app | Address of the API, read when the web app is built. |

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Tiptap and Three.js for the web app. Express, Mongoose and MongoDB for the API.

## Read more

- [Architecture](docs/ARCHITECTURE.md): the parts, the data and the main decisions
- [Flowcharts](docs/FLOWCHARTS.md): saving, access, import, approval and sign-in, step by step
- [API](docs/API.md): every endpoint
