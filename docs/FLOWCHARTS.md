# Flowcharts

## Saving while others type

```mermaid
flowchart TD
  A[Someone types] --> B[Wait 0.4 seconds]
  B --> C[Send operations with their revision]
  C --> D{Did the API answer?}
  D -- No --> E[Show 'Not saved' and try again, waiting longer each time]
  E --> C
  D -- Yes --> F{Was it the latest revision?}
  F -- Yes --> G[Saved]
  F -- No --> H{Does the API still have what was missed?}
  H -- Yes --> I[Merge the missed operations] --> C
  H -- No --> J{Any unsent text?}
  J -- No --> K[Load the document again]
  J -- Yes --> L[Ask: use theirs or keep mine]
  L -- Mine --> M[Theirs goes to the history]
  L -- Theirs --> N[Mine becomes a document of its own]
```

## Deciding who can do what

```mermaid
flowchart TD
  A[Request for a document] --> B{Signed in?}
  B -- No --> C[401: please sign in]
  B -- Yes --> D{Owner, or shared and not past the end date?}
  D -- No --> E[404: does not exist, or no access]
  D -- Yes --> F{In the trash?}
  F -- Yes, and not the owner --> E
  F -- No --> G{Is the role high enough?}
  G -- No --> H[403: says what is missing]
  G -- Yes --> I{Changing an approved document?}
  I -- Yes --> J[409: approved and locked]
  I -- No --> K[Do it, and record it in the activity log]
```

| | View | Comment | Edit | Own |
|---|:-:|:-:|:-:|:-:|
| Read, copy, export | ✓ | ✓ | ✓ | ✓ |
| Comment, reply, resolve | | ✓ | ✓ | ✓ |
| Change the text or title | | | ✓ | ✓ |
| See history and activity | | | ✓ | ✓ |
| Send for review | | | ✓ | ✓ |
| Approve, reopen, share, delete, hand over | | | | ✓ |

## Importing a file

```mermaid
flowchart TD
  A[Choose or drop a file] --> B{.docx, .md or .txt, up to 4 MB?}
  B -- No --> C[Say what is allowed]
  B -- Yes --> D{Which kind?}
  D -- Word --> E[Mammoth reads the styles]
  D -- Markdown --> F[Marked reads the syntax]
  D -- Text --> G[Blank lines become paragraphs]
  E & F & G --> H{Could it be read?}
  H -- No --> I[Say why]
  H -- Yes --> J[Leave out images, turn unsafe links into text]
  J --> K[Check against the editor's schema]
  K --> L[New document, or insert at the cursor]
  L --> M[Say what was left out]
```

## Approving a document

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Review: editor or owner sends for review
  Review --> Draft: editor or owner takes it back
  Draft --> Approved: owner approves
  Review --> Approved: owner approves
  Approved --> Draft: owner reopens
  note right of Approved
    Nobody can change the text.
    Comments stay open.
  end note
```

## Signing up

```mermaid
flowchart TD
  A[Name, email and password] --> B{All valid?}
  B -- No --> C[Say which one to fix]
  B -- Yes --> D{Too many new accounts this hour?}
  D -- Yes --> E[429: try again later]
  D -- No --> F[Hash the password]
  F --> G{Is the email already used?}
  G -- Yes --> H[409: sign in instead]
  G -- No --> I[Create the account and start a session]
  I --> J[Open the page they were on their way to]
```

## Signing in

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as MongoDB
  B->>A: email and password
  A->>D: find the person
  A->>A: compare with the bcrypt hash
  A-->>B: session cookie, 7 days
  B->>A: any request, with the cookie
  A->>D: is this session number still current?
  A-->>B: the answer, or 401
  Note over B,D: "Sign out on every device" raises the number, so older cookies stop working
```
