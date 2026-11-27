-- Seminar Companion: shared live sessions
-- Learners join with a 6-character code (anon key). The tutor holds a secret
-- returned once at session creation; every tutor write goes through a
-- SECURITY DEFINER function that checks it. Secrets live in a table nobody can read.

create extension if not exists pgcrypto;

create table public.sessions (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  title       text not null default 'Live session',
  state       jsonb not null default '{}'::jsonb,   -- echo lines, summary, terms, room question, open check
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '1 day'
);

create table public.session_secrets (
  session_id  uuid primary key references public.sessions(id) on delete cascade,
  secret_hash text not null
);

create table public.questions (
  id          bigint generated always as identity primary key,
  session_id  uuid not null references public.sessions(id) on delete cascade,
  text        text not null check (char_length(text) between 1 and 400),
  who         text not null default 'Anonymous' check (char_length(who) <= 40),
  cluster     text not null default 'general' check (char_length(cluster) <= 60),
  status      text not null default 'waiting' check (status in ('waiting','room','answered')),
  created_at  timestamptz not null default now()
);
create index on public.questions(session_id);

create table public.answers (
  id          bigint generated always as identity primary key,
  session_id  uuid not null references public.sessions(id) on delete cascade,
  check_seq   int not null,
  q_index     int not null check (q_index between 0 and 9),
  option      int not null check (option between 0 and 5),
  learner     text not null check (char_length(learner) <= 40),  -- random per-browser id, not a name
  created_at  timestamptz not null default now(),
  unique (session_id, check_seq, q_index, learner)
);
create index on public.answers(session_id, check_seq);

alter table public.sessions        enable row level security;
alter table public.session_secrets enable row level security;
alter table public.questions       enable row level security;
alter table public.answers         enable row level security;

-- Learners can read live sessions, post questions and answers. No updates or deletes.
create policy "read live sessions" on public.sessions for select to anon, authenticated
  using (expires_at > now());
create policy "read questions" on public.questions for select to anon, authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.expires_at > now()));
create policy "post questions" on public.questions for insert to anon, authenticated
  with check (status = 'waiting' and exists (select 1 from public.sessions s where s.id = session_id and s.expires_at > now()));
create policy "read answers" on public.answers for select to anon, authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.expires_at > now()));
create policy "post answers" on public.answers for insert to anon, authenticated
  with check (exists (select 1 from public.sessions s where s.id = session_id and s.expires_at > now()));
-- session_secrets: no policies, so no client access at all.

-- Tutor: start a session -> returns code + secret (secret shown once, kept in tutor's browser)
create or replace function public.create_session(p_title text)
returns table (session_id uuid, code text, secret text)
language plpgsql security definer set search_path = public, extensions as $$
declare v_code text; v_secret text; v_id uuid;
begin
  loop
    v_code := upper(substr(translate(encode(gen_random_bytes(8),'base64'),'+/=0O1IL','XYZABCDE'),1,6));
    exit when not exists (select 1 from sessions where sessions.code = v_code);
  end loop;
  v_secret := encode(gen_random_bytes(24),'hex');
  insert into sessions(code, title) values (v_code, left(coalesce(nullif(trim(p_title),''),'Live session'),120))
    returning id into v_id;
  insert into session_secrets values (v_id, crypt(v_secret, gen_salt('bf')));
  return query select v_id, v_code, v_secret;
end $$;

create or replace function public._tutor_ok(p_session uuid, p_secret text)
returns boolean language sql security definer set search_path = public, extensions as $$
  select exists (select 1 from session_secrets where session_id = p_session and secret_hash = crypt(p_secret, secret_hash));
$$;

-- Tutor: replace the shared state (echo, summary, room question, open check)
create or replace function public.tutor_set_state(p_session uuid, p_secret text, p_state jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _tutor_ok(p_session, p_secret) then raise exception 'not the tutor for this session'; end if;
  if octet_length(p_state::text) > 200000 then raise exception 'state too large'; end if;
  update sessions set state = p_state, updated_at = now(), expires_at = greatest(expires_at, now() + interval '6 hours')
   where id = p_session;
end $$;

-- Tutor: mark a group of questions as put-to-room / answered
create or replace function public.tutor_set_question_status(p_session uuid, p_secret text, p_ids bigint[], p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _tutor_ok(p_session, p_secret) then raise exception 'not the tutor for this session'; end if;
  if p_status not in ('waiting','room','answered') then raise exception 'bad status'; end if;
  update questions set status = p_status where session_id = p_session and id = any(p_ids);
end $$;

revoke all on function public._tutor_ok(uuid, text) from public, anon, authenticated;
revoke all on function public.create_session(text) from public;
revoke all on function public.tutor_set_state(uuid, text, jsonb) from public;
revoke all on function public.tutor_set_question_status(uuid, text, bigint[], text) from public;
grant execute on function public.create_session(text) to anon, authenticated;
grant execute on function public.tutor_set_state(uuid, text, jsonb) to anon, authenticated;
grant execute on function public.tutor_set_question_status(uuid, text, bigint[], text) to anon, authenticated;

-- Live updates to every browser in the session
alter publication supabase_realtime add table public.sessions, public.questions, public.answers;
