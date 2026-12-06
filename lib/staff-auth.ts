
import {
  randomBytes,
  scrypt,
  timingSafeEqual
} from 'node:crypto';

import { eq, lt } from 'drizzle-orm';
import { cookies } from 'next/headers';

import { openDb } from './db';
import {
  craftsmen,
  craftsmanAccounts,
  craftsmanSessions
} from './schema';

import {
  sessionLifetimeSeconds,
  staffCookieOptions
} from './auth-cookie-policy';

import { sessionDigest } from './staff-access';

const CRAFTSMAN_COOKIE = 'sla7li_craftsman_session';

const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) =>
      error ? reject(error) : resolve(key)
    );
  });

export async function createCraftsmanAccount(
  craftsmanId: string,
  password: string
) {
  if (
    password.length < 10 ||
    password.length > 128 ||
    !/[A-Za-z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    throw new Error('كلمة السر خاصها تكون 10 أحرف على الأقل وفيها حرف ورقم');
  }

  const db = await openDb();

  const [craftsman] = await db
    .select({ id: craftsmen.id, status: craftsmen.status })
    .from(craftsmen)
    .where(eq(craftsmen.id, craftsmanId))
    .limit(1);

  if (!craftsman || craftsman.status !== 'approved') {
    throw new Error('الحساب متاح للصنايعية المعتمدين فقط');
  }

  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt);

  await db
    .insert(craftsmanAccounts)
    .values({
      craftsmanId,
      passwordHash: `${salt}:${hash.toString('hex')}`
    });

  return true;
}

export async function verifyCraftsmanCredentials(
  craftsmanId: string,
  password: string
) {
  if (password.length > 128) return null;

  const db = await openDb();

  const [row] = await db
    .select({
      accountId: craftsmanAccounts.id,
      craftsmanId: craftsmen.id,
      passwordHash: craftsmanAccounts.passwordHash,
      status: craftsmen.status
    })
    .from(craftsmanAccounts)
    .innerJoin(
      craftsmen,
      eq(craftsmanAccounts.craftsmanId, craftsmen.id)
    )
    .where(eq(craftsmanAccounts.craftsmanId, craftsmanId))
    .limit(1);

  const [salt, storedHash] = row?.passwordHash.split(':') ?? [
    '00000000000000000000000000000000',
    '0'.repeat(128)
  ];

  const stored = Buffer.from(storedHash, 'hex');
  const derived = await derive(password, salt);

  if (
    !row ||
    row.status !== 'approved' ||
    stored.length !== derived.length ||
    !timingSafeEqual(derived, stored)
  ) {
    return null;
  }

  return {
    accountId: row.accountId,
    craftsmanId: row.craftsmanId
  };
}

export async function startCraftsmanSession(accountId: string) {
  const db = await openDb();

  const token = randomBytes(32).toString('base64url');
  const now = Date.now();

  await db.transaction(async tx => {
    await tx
      .delete(craftsmanSessions)
      .where(lt(craftsmanSessions.expiresAt, new Date(now)));

    await tx.insert(craftsmanSessions).values({
      accountId,
      tokenHash: sessionDigest(token),
      expiresAt: new Date(now + sessionLifetimeSeconds * 1000)
    });
  });

  (await cookies()).set(CRAFTSMAN_COOKIE, token, {
    ...staffCookieOptions(),
    maxAge: sessionLifetimeSeconds
  });
}

export async function getCraftsmanSession() {
  const jar = await cookies();
  const token = jar.get(CRAFTSMAN_COOKIE)?.value;

  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return null;
  }

  const db = await openDb();

  const [row] = await db
    .select({
      accountId: craftsmanAccounts.id,
      craftsmanId: craftsmen.id,
      name: craftsmen.name,
      status: craftsmen.status
    })
    .from(craftsmanSessions)
    .innerJoin(
      craftsmanAccounts,
      eq(craftsmanSessions.accountId, craftsmanAccounts.id)
    )
    .innerJoin(
      craftsmen,
      eq(craftsmanAccounts.craftsmanId, craftsmen.id)
    )
    .where(eq(craftsmanSessions.tokenHash, sessionDigest(token)))
    .limit(1);

  if (!row || row.status !== 'approved') {
    return null;
  }

  return row;
}

export async function endCraftsmanSession() {
  const jar = await cookies();
  const token = jar.get(CRAFTSMAN_COOKIE)?.value;

  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    const db = await openDb();

    await db
      .delete(craftsmanSessions)
      .where(eq(craftsmanSessions.tokenHash, sessionDigest(token)));
  }

  jar.set(CRAFTSMAN_COOKIE, '', {
    ...staffCookieOptions(),
    maxAge: 0
  });
}
