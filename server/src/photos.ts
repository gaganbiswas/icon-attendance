import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from './config.ts';
import { safeEqual, sign } from './crypto.ts';
import { AppError } from './http.ts';

const root = path.resolve(config.storageDir, 'photos');

/** Stores a base64 JPEG or PNG and returns its key. */
export async function savePhoto(base64: string) {
  const data = Buffer.from(base64.replace(/^data:image\/\w+;base64,/, ''), 'base64');
  const isJpeg = data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  const isPng = data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (!isJpeg && !isPng) throw new AppError(400, 'The photo could not be read. Please take it again.');
  const key = `${randomUUID()}.${isJpeg ? 'jpg' : 'png'}`;
  await mkdir(root, { recursive: true });
  await writeFile(path.join(root, key), data);
  return key;
}
export const deletePhoto = (key: string) => rm(path.join(root, key), { force: true });

/** A link that works for one to two hours. The expiry is rounded so that clients can cache the image. */
export function photoUrl(key: string | null) {
  if (!key) return null;
  const expires = (Math.floor(Date.now() / 3_600_000) + 2) * 3600;
  return `/photos/${key}?e=${expires}&s=${sign(`${key}.${expires}`)}`;
}

export function photoRoutes(app: FastifyInstance) {
  app.get('/photos/:key', async (req, reply) => {
    const { key } = z.object({ key: z.string().regex(/^[0-9a-f-]{36}\.(jpg|png)$/) }).parse(req.params);
    const { e, s } = z.object({ e: z.coerce.number(), s: z.string() }).parse(req.query);
    if (!safeEqual(s, sign(`${key}.${e}`)) || e * 1000 < Date.now()) throw new AppError(403, 'This photo link has expired.');
    const data = await readFile(path.join(root, key)).catch(() => { throw new AppError(404, 'Photo not found.'); });
    return reply.type(key.endsWith('png') ? 'image/png' : 'image/jpeg').header('cache-control', 'private, max-age=3600').send(data);
  });
}
