# Bracket Ops — Tournament Manager

React + Vite port of the original single-file HTML tournament manager, using
Supabase for persistence and Supabase Auth for real admin login (instead of
the original's window.storage + client-side Admin/Guest toggle).

## Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Create a Supabase project** at https://supabase.com (free tier is fine).

3. **Run the schema**: open the SQL editor in your Supabase project and run
   the contents of `supabase/schema.sql`. This creates the shared
   `tournament_state` table, enables Realtime (so every open tab stays in
   sync live), and sets up RLS so anyone can read but only a signed-in user
   can write.

4. **Create your admin account**: in the Supabase dashboard go to
   **Authentication → Users → Add user**, and create yourself an
   email/password login. Then go to **Authentication → Providers → Email**
   and turn **off** "Allow new users to sign up" — this is what makes it a
   single secret account instead of an open registration form.

5. **Set your app credentials**: copy `.env.example` to `.env` and fill in
   your project's URL and publishable/anon key (Project Settings → API):
   ```bash
   cp .env.example .env
   ```

6. **Run it**
   ```bash
   npm run dev
   ```

7. Visit `/login` to sign in as admin. Everyone else who opens the site
   sees the guest view automatically — no toggle to flip anymore.

## Notes

- Admin access is now real: only a signed-in Supabase Auth user can write
  (add teams, generate the bracket, record scores, etc.), enforced by RLS
  in the database — not just hidden in the UI. Reads stay public so guests
  can watch live progress without an account.
- All bracket/scheduling logic (round robin, single/double elimination,
  slot calculation) lives in `src/lib/tournamentLogic.js` as pure functions.

## Project structure

```
src/
  lib/
    supabaseClient.js   Supabase client + shared row id
    tournamentLogic.js  Pure bracket/scheduling/scoring logic
  hooks/
    useTournament.js    Loads/saves tournament state to Supabase, live-syncs via Realtime
    useAuth.js           Tracks the Supabase Auth session (= admin or not)
  pages/
    Login.jsx            /login — email + password sign-in
  components/            One component per section of the original UI
  App.jsx                 Wires state, tabs, and the score modal
```
