# Pixel Perfect Replica

Implement exactly the screenshot and nothing else

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/fe8ec5fc-6ec7-43ae-b5c5-a165b6833d3d).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Workspace navigation

The signed-in area uses a dedicated workspace shell (header, hamburger drawer, plan
sidebar) rather than the marketing header. See [docs/dashboard-shell.md](docs/dashboard-shell.md)
for the navigation map, the new pages and the timeline/aso-ebi database tables.

## Supabase Auth

Sign-up, password reset and Google sign-in depend on Auth settings that only exist in
the Supabase dashboard. See [supabase/AUTH_SETUP.md](supabase/AUTH_SETUP.md) for the Site
URL, the redirect allowlist and the email confirmation setting this app expects.
