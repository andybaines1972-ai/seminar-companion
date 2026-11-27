# Seminar Companion

Live panel for hybrid sessions: live echo, rolling summary, clarify, grouped question queue and tutor-released quick checks.

- **Tutor:** open the site, start a session, share the 6-character code. Feed = your microphone (Edge/Chrome live captions), the Week 8 example, or a Teams .vtt transcript.
- **Learners:** open the site (or the Teams Website tab), enter the code. No sign-in.

Static site on Vercel (push to main deploys). Shared state lives in Supabase (MA Education org): see `supabase/` for the schema, row-level security and the hourly clean-up job. The tutor's controls are protected by a per-session secret kept only in the tutor's browser.
