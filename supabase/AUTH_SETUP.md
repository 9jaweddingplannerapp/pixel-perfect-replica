# Supabase Auth settings

The app's sign-up, sign-in, password reset and Google button depend on Auth settings
that live only in the Supabase dashboard. A fresh project starts with defaults that
send confirmation and recovery links to the wrong place, so set these before testing
any account flow.

`SITE_URL` below means the app's primary public origin — the one people open, with no
trailing slash (for example `https://9jaweddingplanner.com` or the Lovable preview
URL). Everything else in this file is derived from it.

## 1. Site URL

Dashboard: **Authentication → URL Configuration → Site URL**

```
SITE_URL
```

This is the origin used when a link is sent without an explicit `redirectTo`.

## 2. Redirect allowlist

Dashboard: **Authentication → URL Configuration → Redirect URLs**

Add both paths, with the production origin plus the local dev origin so the flows work
in both places:

```
SITE_URL/login
SITE_URL/reset-password
http://localhost:3000/login
http://localhost:3000/reset-password
http://127.0.0.1:3000/login
http://127.0.0.1:3000/reset-password
```

Wildcards are accepted (`SITE_URL/**` covers both paths, but listing the two paths is
tighter). Why exactly these two:

- `src/routes/register.couple.tsx` and `src/routes/register.vendor.tsx` call
  `signUp` with `emailRedirectTo: window.location.origin + "/login"`, and
  `src/components/auth-shell.tsx` resends the confirmation with the same redirect.
- `src/routes/forgot-password.tsx` calls `resetPasswordForEmail` with
  `redirectTo: window.location.origin + "/reset-password"`. The recovery token arrives
  in the URL hash and `src/routes/reset-password.tsx` calls `auth.updateUser` with the
  resulting session, so the link must land on that exact route.
- `src/routes/login.tsx` starts Google sign-in with `redirect_uri` of
  `window.location.origin + "/login"`.

Any other host you deploy to (preview domains, a custom domain) must be added to the
allowlist too, or its links fall back to the Site URL.

## 3. Email confirmation

Dashboard: **Authentication → Sign In / Providers → Email → Confirm email: ON**

Confirmation must stay **on**. Both registration routes render the "Check your email"
screen (`CheckEmail` in `src/components/auth-shell.tsx`) rather than signing the user
in, and `handle_new_user` already created the profile and role row at signup, so an
unconfirmed account is only reachable once the link is clicked. Turning confirmation
off leaves that screen unreachable and skips the verified-email step the vendor
pipeline assumes.

While there: set **Minimum password length to 8**, matching the check in
`src/routes/reset-password.tsx`.

Sender identity (**Authentication → Emails**) needs a verified custom SMTP sender
before launch, otherwise mail comes from `noreply@mail.app.supabase.io` and is rate
limited to a few messages an hour.

## 4. Google sign-in

Dashboard: **Authentication → Sign In / Providers → Google**

The login page calls `supabase.auth.signInWithOAuth({ provider: "google" })`
directly (`src/routes/login.tsx`), so it no longer depends on the Lovable auth helper.
Two things are required:

- Enable the Google provider on the Supabase project and register
  `https://<project-ref>.supabase.co/auth/v1/callback` as an authorized redirect URI in
  the Google Cloud console, with the client ID/secret stored in the Supabase dashboard.
- Keep `SITE_URL/login` in the allowlist; the call redirects back there.

Until the provider is enabled, the button redirects to Google's consent screen and
fails with `provider is not enabled`, which the login page shows as a sign-in error.
The generated Lovable auth helper (`src/integrations/lovable/index.ts`) and its
`@lovable.dev/cloud-auth-js` dependency have been removed, so nothing here depends on
the Lovable project being connected.

The current project ref is `cgrobpzgtoztiwgjcacy`.

## 5. Machine-readable copy

`supabase/config.toml` carries the same values for the Supabase CLI, but its `[auth]`
block describes the **local dev server only** — `site_url` is `http://localhost:3000`
and the allowlist is the `localhost`/`127.0.0.1` pair.

Never run `supabase config push` with this file: it would overwrite the deployed Site
URL and allowlist with localhost and break confirmation and password-reset links in
production. Set `SITE_URL` and the allowlist in the dashboard as described above; the
`REPLACE_ME` comment in the config file marks where the deployed origin belongs.

## Checklist

- [ ] Site URL set to the public origin
- [ ] `/login` and `/reset-password` allowlisted for every host in use
- [ ] Confirm email ON, minimum password length 8
- [ ] SMTP sender configured
- [ ] Google provider enabled with the `/auth/v1/callback` redirect URI (or the Lovable
      helper replaced)
- [ ] A real sign-up → confirmation link → sign-in, and a password reset round trip,
      both exercised on the deployed origin
