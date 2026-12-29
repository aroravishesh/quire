# Architecture

## The parts

```mermaid
flowchart LR
  subgraph Browser
    UI[Pages and panels]
    Editor[Tiptap editor]
    Syncer[Syncer]
    UI --- Editor
    Editor <-->|operations| Syncer
  end
  Web[Next.js web app]
  subgraph API[Express API]
    Routes[Routes and validation]
    Access[Access rules]
    Sync[Sync]
    Docs[Documents and versions]
    Import[File import]
    Team[Comments, activity, notifications]
    Routes --> Access
    Access --> Sync & Docs & Import & Team
  end
  DB[(MongoDB)]
  Syncer -->|/api| Web
  UI -->|/api| Web
  Web -->|forwards /api| Routes
  Sync & Docs & Team --> DB
```

The browser only talks to the web app, which forwards `/api` to the API. The session cookie is therefore first-party, and there is no cross-site access to configure. The API keeps nothing in memory between requests, so it can run as one server, many servers or serverless functions.

## The data

```mermaid
erDiagram
  USER ||--o{ DOCUMENT : owns
  USER }o--o{ DOCUMENT : "is given access to"
  DOCUMENT ||--o{ VERSION : "keeps earlier"
  DOCUMENT ||--o{ COMMENT : has
  COMMENT ||--o{ COMMENT : "is replied to by"
  DOCUMENT ||--o{ ACTIVITY : records
  DOCUMENT ||--o{ PRESENCE : "is open for"
  USER ||--o{ NOTIFICATION : receives
  DOCUMENT {
    string title
    json content
    int revision
    list recent "latest operations"
    list shares "person, role, end date"
    string status "draft, review, approved"
  }
  VERSION {
    json content
    int revision
    date editedAt
  }
  ACTIVITY {
    string type
    string detail
    date createdAt
  }
  PRESENCE {
    object cursor
    date seenAt "expires"
  }
```

## How people type together

This follows the model behind Google Docs: **operations, one order, and merging in the editor**.

- Typing produces small operations, such as "insert *hello* at position 12".
- Every document has a revision, which counts the operations so far.
- An editor sends its operations with the revision they were made on. The API saves them only if that is still the latest revision. MongoDB makes that check and the save in one step, so it alone decides the order.
- If someone else was first, nothing is saved. The editor gets the operations it missed, moves its own on top of them and sends again.

```mermaid
sequenceDiagram
  participant M as Maya
  participant S as API and MongoDB
  participant A as Arjun
  Note over M,A: Both have revision 10
  M->>S: insert "Hello", based on 10
  S-->>M: saved, now 11
  A->>S: insert "World", based on 10
  S-->>A: not saved, here is what you missed (11)
  Note over A: Puts "Hello" in, moves "World" after it
  A->>S: insert "World", based on 11
  S-->>A: saved, now 12
  M->>S: anything new since 11?
  S-->>M: insert "World" (12)
  Note over M,A: Both show the same text
```

Three things keep it safe:

- **Sending twice is harmless.** If an answer is lost, the editor sends again. The revision has moved on, so nothing is saved twice, and the editor recognises its own operations when they come back.
- **Content and operations cannot disagree.** The latest operations are stored inside the document, so both change in one write.
- **Nothing is dropped silently.** If an editor missed more than the API still keeps, it loads the document again. If it also has unsent text, the person chooses which version to keep. Theirs stays in the history, and yours becomes a document of its own.

## Decisions

| Decision | Why | What it costs |
|---|---|---|
| Ask for changes every second while others are here, every five seconds when alone | Works on any host and needs no open connections | Others' typing appears about a second later, and each open editor costs one small request a second |
| The API runs every operation itself | Content is checked against the editor's own schema before it is stored, so a harmful link or broken structure cannot get in | The API must know the same schema as the editor |
| Store the document as JSON, not HTML | It can be checked, and needs no cleaning before it is shown | Exports need a conversion |
| Keep access inside the document | One query answers both "may they?" and "save it" | A document shared with thousands of people would need its own table |
| No access looks the same as no document | Nobody can find out which documents exist | A mistyped link gives the same message |
| Comments remember the words, not a position | People who can only comment never change the text | If the words change, the comment stays but loses its highlight |

## Security

- Sessions are signed, `httpOnly` cookies. A person can end all of their sessions at once.
- Passwords are stored as bcrypt hashes. After 20 wrong passwords an account waits 15 minutes, and floods of new accounts are stopped. Both counts are in the database, so every server instance shares them.
- Roles, end dates and approval locks are checked by the API on every request, never only in the browser.
- Viewers and commenters cannot see version history or the activity log, because these can hold text that was removed.
- Sharing suggests only people you already work with, never everyone who has an account.
- The downloaded activity log cannot run spreadsheet formulas.

## Limits today

- Search reads the text of the documents a person can open. That is quick for hundreds of documents; many thousands would need a search index.
- The last 50 versions are kept, one for every five minutes of editing.
- Images are not supported yet.
- Sign-up does not confirm the email address, and there is no password reset or single sign-on.

## If it grows

1. Send changes over an open connection instead of asking each second
2. Add a search index
3. Move operations to their own collection, with a saved copy of the document every few hundred
4. Confirm email addresses, then add password reset, single sign-on and workspaces
