begin;
create table public.ti_profiles (id uuid primary key references auth.users(id) on delete cascade, username text not null check (username ~ '^[A-Za-z0-9_]{3,16}$'));
create unique index ti_profiles_username on public.ti_profiles(lower(username));
create table public.ti_runs (player uuid not null references public.ti_profiles(id) on delete cascade, run_id text not null check (run_id ~ '^[a-f0-9]{32}$'), score integer not null check(score >= 0), wave integer not null check(wave > 0), primary key(player,run_id));
create table public.ti_likes (sender uuid not null references public.ti_profiles(id) on delete cascade, recipient uuid not null references public.ti_profiles(id) on delete cascade, primary key(sender,recipient), check(sender <> recipient));
create index ti_likes_recipient on public.ti_likes(recipient);
create table public.ti_messages (id bigint generated always as identity primary key, player uuid not null references public.ti_profiles(id) on delete cascade, body text not null check(char_length(btrim(body)) between 1 and 300), created_at timestamptz not null default now());
create table public.ti_activity (id bigint generated always as identity primary key, player uuid not null references public.ti_profiles(id) on delete cascade, body text not null, created_at timestamptz not null default now());
create table public.ti_streams (name text primary key, revision bigint not null default 0);
insert into public.ti_streams(name) values ('chat'),('leaderboard'),('activity');
alter table public.ti_profiles enable row level security;
alter table public.ti_runs enable row level security;
alter table public.ti_likes enable row level security;
alter table public.ti_messages enable row level security;
alter table public.ti_activity enable row level security;
alter table public.ti_streams enable row level security;
revoke all on public.ti_profiles,public.ti_runs,public.ti_likes,public.ti_messages,public.ti_activity,public.ti_streams from public,anon,authenticated;
grant select on public.ti_streams to anon,authenticated;
create policy "Read arcade event counters" on public.ti_streams for select to anon,authenticated using(true);
alter publication supabase_realtime add table public.ti_streams;
create function public.ti_create_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ti_profiles(id,username) values(new.id,new.raw_user_meta_data ->> 'username');
  return new;
end; $$;
revoke all on function public.ti_create_profile() from public,anon,authenticated;
create trigger ti_on_signup after insert on auth.users for each row when(new.raw_user_meta_data ->> 'app' = 'type-invaders') execute function public.ti_create_profile();
create function public.ti_api(action text,payload jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare pilot uuid := auth.uid(); pilot_name text; target uuid; points integer; packet jsonb;
begin
  select username into pilot_name from public.ti_profiles where id=pilot;
  case action
    when 'session' then return jsonb_build_object('user',case when pilot_name is not null then jsonb_build_object('id',pilot,'username',pilot_name) end);
    when 'leaderboard' then return jsonb_build_object('players',coalesce((
      select jsonb_agg(to_jsonb(r) order by r.score desc,lower(r.username)) from (
        select p.id,p.username,best.score,(select count(*) from public.ti_likes where recipient=p.id) as likes,
          exists(select from public.ti_likes where sender=pilot and recipient=p.id) as liked
        from public.ti_profiles p join (select player,max(score) as score from public.ti_runs group by player) best on best.player=p.id
        where best.score > 0 order by best.score desc,lower(p.username) limit 5
      ) r),'[]'::jsonb));
    when 'chat' then return jsonb_build_object('messages',coalesce((
      select jsonb_agg(to_jsonb(m) order by m.id) from (select m.id,p.username,m.body from public.ti_messages m join public.ti_profiles p on p.id=m.player order by m.id desc limit 50) m),'[]'::jsonb));
    when 'activity' then return jsonb_build_object('entries',coalesce((
      select jsonb_agg(to_jsonb(a) order by a.id) from (select id,body from public.ti_activity where created_at > now()-interval '15 seconds' order by id desc limit 20) a),'[]'::jsonb));
    else null;
  end case;
  if pilot_name is null then raise exception 'Sign in to use this feature.' using errcode='42501'; end if;
  case action
    when 'missions' then return jsonb_build_object('stats',(select jsonb_build_object('count',count(*),'best',max(score),'wave',max(wave)) from public.ti_runs where player=pilot));
    when 'save_run' then
      if (payload ->> 'userId') is distinct from pilot::text then raise exception 'This mission belongs to a different account.' using errcode='42501'; end if;
      insert into public.ti_runs(player,run_id,score,wave) values(pilot,payload ->> 'runId',(payload ->> 'score')::integer,(payload ->> 'wave')::integer) on conflict(player,run_id) do nothing;
      if found then update public.ti_streams set revision=revision+1 where name='leaderboard'; end if;
    when 'set_like' then
      target := (payload ->> 'recipient')::uuid;
      if target is null or target=pilot or jsonb_typeof(payload -> 'liked') is distinct from 'boolean' or not exists(select from public.ti_profiles where id=target) then raise exception 'Choose another player.'; end if;
      if (payload ->> 'liked')::boolean then insert into public.ti_likes values(pilot,target) on conflict do nothing;
      else delete from public.ti_likes where sender=pilot and recipient=target; end if;
      if found then update public.ti_streams set revision=revision+1 where name='leaderboard'; end if;
      return jsonb_build_object('likes',(select count(*) from public.ti_likes where recipient=target));
    when 'send_message' then
      insert into public.ti_messages(player,body) values(pilot,btrim(payload ->> 'message'));
      update public.ti_streams set revision=revision+1 where name='chat';
    when 'send_activity' then
      points := (payload ->> 'score')::integer;
      if points is null or points < 0 or coalesce(payload ->> 'kind','') not in ('start','score','lost') then raise exception 'Invalid game activity.'; end if;
      delete from public.ti_activity where created_at <= now()-interval '1 minute';
      insert into public.ti_activity as a (player,body) values(pilot,pilot_name || case payload ->> 'kind' when 'start' then ' started playing!' when 'lost' then ' finished with '||points||' points!' else ' reached '||points||' points!' end) returning jsonb_build_object('id',a.id,'body',a.body) into packet;
      update public.ti_streams set revision=revision+1 where name='activity';
      return packet;
    else raise exception 'Unknown action.';
  end case;
  return jsonb_build_object('ok',true);
end; $$;
revoke all on function public.ti_api(text,jsonb) from public,anon,authenticated;
grant execute on function public.ti_api(text,jsonb) to anon,authenticated;
commit;
