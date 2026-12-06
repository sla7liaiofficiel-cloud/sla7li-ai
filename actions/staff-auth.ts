
'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import {
  guardPublicSubmission,
  publicRequestOrigin
} from '@/lib/public-form-guard';

import {
  verifyCraftsmanCredentials,
  startCraftsmanSession,
  endCraftsmanSession
} from '@/lib/craftsman-auth';

export async function signInCraftsman(
  _: { error?: string },
  form: FormData
): Promise<{ error?: string }> {
  const h = await headers();

  const request = new Request(
    publicRequestOrigin(new Request('http://localhost')),
    { headers: h }
  );

  const rejected = guardPublicSubmission(
    request,
    {
      resource: 'craftsman-login',
      moderation: 'auto',
      rateLimit: {
        max: 8,
        windowMs: 60_000
      }
    },
    form
  );

  if (rejected) {
    return {
      error: (await rejected.json()).error as string
    };
  }

  const craftsmanId = form.get('craftsmanId');
  const password = form.get('password');

  if (
    typeof craftsmanId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(craftsmanId) ||
    typeof password !== 'string' ||
    !password ||
    password.length > 128
  ) {
    return {
      error: 'المرجو إدخال رقم الحساب وكلمة المرور بشكل صحيح.'
    };
  }

  try {
    const account = await verifyCraftsmanCredentials(
      craftsmanId,
      password
    );

    if (!account) {
      return {
        error: 'رقم الحساب أو كلمة المرور غير صحيحة، أو الحساب غير معتمد.'
      };
    }

    await startCraftsmanSession(account.accountId);
  } catch {
    return {
      error: 'تعذّر تسجيل الدخول الآن. المرجو المحاولة من جديد.'
    };
  }

  redirect('/craftsman/dashboard');
}

export async function signOutCraftsman() {
  await endCraftsmanSession();
  redirect('/craftsman/login');
}
