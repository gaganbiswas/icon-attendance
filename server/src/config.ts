const need = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Run "npm run setup" first.`);
  return value;
};

export const config = {
  port: Number(process.env.PORT ?? 4100),
  databaseUrl: need('DATABASE_URL'),
  photoSecret: need('PHOTO_SECRET'),
  storageDir: process.env.STORAGE_DIR ?? './storage',
  trustProxy: process.env.TRUST_PROXY === 'true',
  smtp: {
    host: process.env.SMTP_HOST ?? '',
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER ?? '',
    password: process.env.SMTP_PASSWORD ?? '',
    from: process.env.EMAIL_FROM ?? 'ICON Attendance <no-reply@example.test>',
  },
};
