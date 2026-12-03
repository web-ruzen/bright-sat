-- BRIGHT SAT: Supabase > SQL Editor ichiga to'liq qo'yib, "Run" bosing.

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  password_hash text not null,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now()
);

-- Foydalanuvchi o'chirilsa, uning natijalari ham o'z-o'zidan o'chadi (on delete cascade)
create table if not exists progress (
  user_id uuid not null references users(id) on delete cascade,
  word text not null,
  level int not null default 0 check (level between 0 and 3),
  updated_at timestamptz not null default now(),
  primary key (user_id, word)
);

create or replace view leaderboard as
select
  u.username,
  count(*) filter (where p.level >= 3)::int as learned,
  count(*) filter (where p.level > 0)::int  as started,
  max(p.updated_at) as last_active
from users u
left join progress p on p.user_id = u.id
where u.role = 'user'
group by u.username;

-- Ma'lumotlarga faqat server (secret kalit) kira oladi, brauzer to'g'ridan-to'g'ri kira olmaydi
alter table users enable row level security;
alter table progress enable row level security;
revoke all on leaderboard from anon, authenticated;
