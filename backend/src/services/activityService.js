const Activity = require('../models/Activity');
const Notification = require('../models/Notification');
const { roleOf } = require('./accessService');

const PERSON = 'name email title color';
const EDITED_EVERY_MS = 60 * 60 * 1000;

const log = (document, actor, type, extra) => Activity.create({ document, actor, type, ...extra });

/** Autosave runs every second or so; one "edited" entry an hour per person says enough. */
async function logEdit(document, actor) {
  const recent = await Activity.exists({ document, actor, type: 'edited', createdAt: { $gt: new Date(Date.now() - EDITED_EVERY_MS) } });
  if (!recent) await log(document, actor, 'edited');
}

/** Text that a spreadsheet will show, and never run as a formula. */
const cell = (value) => `"${String(value ?? '').replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`;

/** The whole log, for keeping or for an auditor. */
async function activityCsv(document) {
  const found = await Activity.find({ document }).sort({ createdAt: 1, _id: 1 }).populate('actor person', PERSON);
  const rows = found.map((a) => [a.createdAt.toISOString(), a.actor?.name, a.actor?.email, a.type, a.person?.email, a.detail]);
  return `${[['Time (UTC)', 'Person', 'Email', 'Action', 'About', 'Detail'], ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

async function listActivity(document) {
  const found = await Activity.find({ document }).sort({ createdAt: -1, _id: -1 }).limit(100).populate('actor person', PERSON);
  return found.map((a) => ({
    id: String(a._id), type: a.type, detail: a.detail, at: a.createdAt,
    actor: a.actor?.toPublic() ?? null, person: a.person?.toPublic() ?? null,
  }));
}

/** Tells people about something, but never the person who did it. */
async function notify(userIds, { actor, document, type, detail }) {
  const to = [...new Set(userIds.map(String))].filter((id) => id !== String(actor));
  if (to.length) await Notification.create(to.map((user) => ({ user, actor, document, type, detail })));
}

async function listNotifications(userId) {
  const found = await Notification.find({ user: userId }).sort({ createdAt: -1 }).limit(30)
    .populate('actor', PERSON).populate('document', 'title owner shares deletedAt');
  return found
    // Losing access also means losing what was said there.
    .filter((n) => n.actor && n.document && !n.document.deletedAt && roleOf(n.document, userId))
    .map((n) => ({
      id: String(n._id), type: n.type, detail: n.detail, at: n.createdAt, read: !!n.readAt,
      actor: n.actor.toPublic(), document: { id: String(n.document._id), title: n.document.title },
    }));
}

const markAllRead = (userId) => Notification.updateMany({ user: userId, readAt: null }, { readAt: new Date() });

module.exports = { activityCsv, listActivity, listNotifications, log, logEdit, markAllRead, notify };
