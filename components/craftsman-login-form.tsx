
'use client';

import { useActionState } from 'react';
import { useState } from 'react';

import { signInCraftsman } from '@/actions/craftsman-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function CraftsmanLoginForm() {
  const [state, action, pending] = useActionState(
    signInCraftsman,
    {}
  );

  const [craftsmanId, setCraftsmanId] = useState('');

  return (
    <form action={action} className="stack" noValidate>
      <input
        type="text"
        hidden
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
      />

      <label className="field" htmlFor="craftsman-id">
        رقم حساب الصنايعي
        <Input
          id="craftsman-id"
          className="field-control"
          name="craftsmanId"
          value={craftsmanId}
          onChange={e => setCraftsmanId(e.target.value)}
          autoComplete="username"
          maxLength={36}
          required
        />
      </label>

      <label className="field" htmlFor="craftsman-password">
        كلمة المرور
        <Input
          id="craftsman-password"
          className="field-control"
          name="password"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          required
        />
      </label>

      {state.error && (
        <p role="alert" className="text-small text-destructive">
          {state.error}
        </p>
      )}

      <Button
        className="site-button w-full"
        type="submit"
        disabled={pending}
      >
        {pending ? 'جارٍ تسجيل الدخول…' : 'دخول الصنايعي'}
      </Button>
    </form>
  );
}
