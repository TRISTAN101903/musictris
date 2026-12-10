import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createId, hashPassword, signToken, verifyPassword } from '../utils/crypto.js';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  username: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9_.-]+$/),
  displayName: z.string().min(2).max(60),
  password: z.string().min(8).max(128),
  accountType: z.enum(['user', 'artist']).optional(),
});

const loginSchema = z.object({
  emailOrUsername: z.string().min(2),
  password: z.string().min(1),
});

const updateSettingsSchema = z.object({
  displayName: z.string().min(2).max(60).optional(),
  preferredQuality: z.enum(['auto', 'standard', 'high', 'lossless', 'hi_res']).optional(),
  avatarUrl: z.string().max(500).nullable().optional(),
});

router.get('/bootstrap-status', async (_req, res) => {
  const db = await getDb();
  const row = await db.get<{ count: number }>(
    `SELECT COUNT(*) AS count FROM users WHERE role = 'admin'`,
  );
  res.json({ hasAdmin: Number(row?.count ?? 0) > 0 });
});

router.post('/bootstrap-admin', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  const existingAdmin = await db.get<{ count: number }>(
    `SELECT COUNT(*) AS count FROM users WHERE role = 'admin'`,
  );
  if (Number(existingAdmin?.count ?? 0) > 0) {
    res.status(409).json({ error: 'Admin account already initialized. Please sign in.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const username = parsed.data.username.toLowerCase().trim();
  const id = createId('usr');
  const passwordHash = hashPassword(parsed.data.password);

  try {
    await db.run(
      `INSERT INTO users (id, email, username, display_name, password_hash, role, preferred_quality)
       VALUES (?, ?, ?, ?, ?, 'admin', 'lossless')`,
      [id, email, username, parsed.data.displayName.trim(), passwordHash],
    );
  } catch {
    res.status(409).json({ error: 'Email or username already exists' });
    return;
  }

  const token = signToken({ sub: id, role: 'admin', username });
  res.status(201).json({
    token,
    user: {
      id,
      email,
      username,
      displayName: parsed.data.displayName.trim(),
      role: 'admin',
      preferredQuality: 'lossless',
      avatarUrl: null,
    },
  });
});

router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid registration data', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  const email = parsed.data.email.toLowerCase().trim();
  const username = parsed.data.username.toLowerCase().trim();
  const role = parsed.data.accountType === 'artist' ? 'artist' : 'user';
  const id = createId('usr');

  const existing = await db.get<{ id: string }>(
    'SELECT id FROM users WHERE email = ? OR username = ?',
    [email, username],
  );
  if (existing) {
    res.status(409).json({ error: 'Email or username is already registered' });
    return;
  }

  await db.run(
    `INSERT INTO users (id, email, username, display_name, password_hash, role, preferred_quality)
     VALUES (?, ?, ?, ?, ?, ?, 'auto')`,
    [id, email, username, parsed.data.displayName.trim(), hashPassword(parsed.data.password), role],
  );

  const token = signToken({ sub: id, role, username });
  res.status(201).json({
    token,
    user: {
      id,
      email,
      username,
      displayName: parsed.data.displayName.trim(),
      role,
      preferredQuality: 'auto',
      avatarUrl: null,
    },
  });
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Email/username and password are required' });
    return;
  }

  const db = await getDb();
  const identifier = parsed.data.emailOrUsername.toLowerCase().trim();
  const user = await db.get<{
    id: string;
    email: string;
    username: string;
    display_name: string;
    password_hash: string;
    role: 'user' | 'artist' | 'moderator' | 'admin';
    preferred_quality: string;
    avatar_url: string | null;
    is_active: number;
  }>('SELECT * FROM users WHERE email = ? OR username = ?', [identifier, identifier]);

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  if (!user.is_active) {
    res.status(403).json({ error: 'Account is suspended' });
    return;
  }

  const token = signToken({ sub: user.id, role: user.role, username: user.username });
  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
      preferredQuality: user.preferred_quality,
      avatarUrl: user.avatar_url,
    },
  });
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const user = await db.get<{
    id: string;
    email: string;
    username: string;
    display_name: string;
    role: string;
    preferred_quality: string;
    avatar_url: string | null;
    created_at: string;
  }>(
    'SELECT id, email, username, display_name, role, preferred_quality, avatar_url, created_at FROM users WHERE id = ?',
    [req.user!.sub],
  );
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
      preferredQuality: user.preferred_quality,
      avatarUrl: user.avatar_url,
      createdAt: user.created_at,
    },
  });
});

router.patch('/settings', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = updateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings update', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  const existing = await db.get<{
    display_name: string;
    preferred_quality: string;
    avatar_url: string | null;
  }>('SELECT display_name, preferred_quality, avatar_url FROM users WHERE id = ?', [req.user!.sub]);

  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const nextDisplay = parsed.data.displayName?.trim() ?? existing.display_name;
  const nextQuality = parsed.data.preferredQuality ?? existing.preferred_quality;
  const nextAvatar =
    parsed.data.avatarUrl !== undefined ? parsed.data.avatarUrl : existing.avatar_url;

  await db.run(
    `UPDATE users SET display_name = ?, preferred_quality = ?, avatar_url = ?, updated_at = datetime('now') WHERE id = ?`,
    [nextDisplay, nextQuality, nextAvatar, req.user!.sub],
  );

  res.json({
    displayName: nextDisplay,
    preferredQuality: nextQuality,
    avatarUrl: nextAvatar,
  });
});

export default router;
