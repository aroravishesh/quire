const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    /** A public demo account. Its password is no secret, so wrong guesses must not lock it for others. */
    demo: { type: Boolean, default: false },
    title: { type: String, default: '' },
    color: { type: String, default: '#2563eb' },
    /** Raised to end every session at once. Each session carries the number it started with. */
    sessionVersion: { type: Number, default: 0 },
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true },
);

userSchema.methods.toPublic = function toPublic() {
  return { id: String(this._id), name: this.name, email: this.email, title: this.title, color: this.color };
};

module.exports = mongoose.model('User', userSchema);
