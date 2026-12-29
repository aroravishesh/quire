const bcrypt = require('bcryptjs');
const { marked } = require('marked');
const { generateJSON } = require('@tiptap/html/server');
const Activity = require('../models/Activity');
const Comment = require('../models/Comment');
const Document = require('../models/Document');
const User = require('../models/User');
const { extensions, parseContent } = require('../services/contentService');

/** Public on purpose: these accounts exist so anyone can try sharing. */
const DEMO_PASSWORD = 'quire-demo';
const PEOPLE = [
  { name: 'Maya Chen', email: 'maya@quire.demo', title: 'Product lead', color: '#1a2670' },
  { name: 'Arjun Rao', email: 'arjun@quire.demo', title: 'Engineer', color: '#0e8a5f' },
  { name: 'Lena Fischer', email: 'lena@quire.demo', title: 'Design', color: '#8a2f6b' },
];

const DOCUMENTS = [
  {
    title: 'Q1 launch plan', owner: 0, shares: [[1, 'editor'], [2, 'commenter']], hoursAgo: 2,
    body: `# Q1 launch plan

We ship the new onboarding in **three stages**, so support never sees every customer change at once.

## What has to be true

1. New accounts reach their first document in *under two minutes*
2. Import covers Word, Markdown and plain text
3. Sharing works without a support ticket

## Risks

- Images in imported files are left out
- Two people editing one paragraph still need to talk to each other

## Who does what

| Stage | Owner | Ready by |
|---|---|---|
| Invite only | Maya | 12 January |
| New accounts | Arjun | 26 January |
| Everyone | Lena | 9 February |

> If a stage slips, we move the date. We do not merge the stages.

Questions go to [the launch channel](https://example.com/launch).`,
  },
  {
    title: 'Interview notes: operations teams', owner: 0, shares: [], hoursAgo: 27,
    body: `## What we heard

People keep a *final* version, a **real final** version, and a copy in email. They do not trust any of them.

- "I just want to know which one is current."
- "I should be able to look without breaking it."

## What it means

Show who owns a document, and what each person can do, wherever the document appears.`,
  },
  {
    title: 'API conventions', owner: 1, shares: [[0, 'editor']], hoursAgo: 50,
    body: `# API conventions

Every error has a \`code\` for programs and a \`message\` for people.

### Status codes

- **404** when someone has no access, so ids cannot be probed
- **403** when they have access, but not enough
- **409** when a newer version exists`,
  },
  {
    title: 'Brand voice', owner: 2, shares: [[0, 'viewer'], [1, 'viewer']], hoursAgo: 74,
    body: `# Brand voice

Say the plain thing first.

1. Name what happened
2. Say what to do next
3. Stop`,
  },
];

/** Adds the demo data once. Returns false if it is already there. */
async function seed() {
  if (await User.exists({ email: PEOPLE[0].email })) return false;
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const users = await User.create(PEOPLE.map((p) => ({ ...p, passwordHash, demo: true })));
  const documents = await Document.create(DOCUMENTS.map(({ title, body, owner, shares, hoursAgo }) => ({
    title,
    ...parseContent(generateJSON(marked.parse(body, { async: false }), extensions)),
    owner: users[owner]._id,
    lastEditedBy: users[owner]._id,
    contentUpdatedAt: new Date(Date.now() - hoursAgo * 3600 * 1000),
    shares: shares.map(([user, role]) => ({ user: users[user]._id, role })),
    starredBy: title === DOCUMENTS[0].title ? [users[0]._id] : [],
  })));
  await Activity.create(documents.map((d) => ({ document: d._id, actor: d.owner, type: 'created', createdAt: d.contentUpdatedAt })));
  const [question] = await Comment.create([{ document: documents[0]._id, author: users[2]._id, body: 'Is this for new accounts only, or for people who come back too?', quote: 'under two minutes' }]);
  await Comment.create([{ document: documents[0]._id, author: users[1]._id, parent: question._id, body: 'New accounts only. I will make that clearer.' }]);
  return true;
}

module.exports = { DEMO_PASSWORD, PEOPLE, seed };
