const { db } = require("../../db");

const defaults = {
  name: "Admin User",
  email: "admin@cikettech.com",
  role: "Administrator",
  language: "English",
  emailNotifications: true,
  socialLinks: {
    facebook: "",
    linkedin: "",
    twitter: "",
    instagram: "",
  },
};

async function getSettings() {
  const row = await db.prepare(`SELECT data FROM settings WHERE id = 'singleton'`).get();
  if (!row) {
    await db.prepare(`INSERT INTO settings (id, data) VALUES ('singleton', ?) ON CONFLICT (id) DO NOTHING`).run(JSON.stringify(defaults));
    return { ...defaults };
  }
  const stored = JSON.parse(row.data);
  // Merge in any default fields added after this row was first created (e.g. socialLinks).
  return { ...defaults, ...stored, socialLinks: { ...defaults.socialLinks, ...stored.socialLinks } };
}

async function updateSettings(patch) {
  const current = await getSettings();
  const { role, socialLinks, ...rest } = patch || {}; // role is not user-editable
  const next = {
    ...current,
    ...rest,
    socialLinks: socialLinks ? { ...current.socialLinks, ...socialLinks } : current.socialLinks,
  };
  await db.prepare(`UPDATE settings SET data = ? WHERE id = 'singleton'`).run(JSON.stringify(next));
  return next;
}

module.exports = { getSettings, updateSettings };
