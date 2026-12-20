-- Run this migration in the Supabase SQL Editor for the KRAYNOR project.
-- Afterward, add your Auth user UUID as the initial owner using the SQL at the end.

create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    username text not null unique check (username ~ '^[a-z0-9_]{3,16}$'),
    display_name text not null check (char_length(btrim(display_name)) between 1 and 32),
    bio text not null default '' check (char_length(bio) <= 280),
    last_seen_at timestamptz not null default now(),
    created_at timestamptz not null default now()
);

create table if not exists public.friend_requests (
    id uuid primary key default gen_random_uuid(),
    sender_id uuid not null references public.profiles(id) on delete cascade,
    receiver_id uuid not null references public.profiles(id) on delete cascade,
    status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
    created_at timestamptz not null default now(),
    check (sender_id <> receiver_id)
);

create table if not exists public.messages (
    id uuid primary key default gen_random_uuid(),
    sender_id uuid not null references public.profiles(id) on delete cascade,
    recipient_id uuid not null references public.profiles(id) on delete cascade,
    body text not null check (char_length(btrim(body)) between 1 and 2000),
    created_at timestamptz not null default now(),
    check (sender_id <> recipient_id)
);

create unique index if not exists launcher_friend_requests_unique_active_pair_idx
    on public.friend_requests (
        least(sender_id, receiver_id),
        greatest(sender_id, receiver_id)
    )
    where status in ('pending', 'accepted');
create index if not exists launcher_friend_requests_sender_created_idx
    on public.friend_requests (sender_id, created_at desc);
create index if not exists launcher_friend_requests_receiver_created_idx
    on public.friend_requests (receiver_id, created_at desc);
create index if not exists launcher_messages_conversation_created_idx
    on public.messages (sender_id, recipient_id, created_at);

create table if not exists public.launcher_suggestions (
    id uuid primary key default gen_random_uuid(),
    author_id uuid not null references auth.users(id) on delete cascade,
    title text not null check (char_length(btrim(title)) between 5 and 80),
    details text not null check (char_length(btrim(details)) between 10 and 500),
    category text not null check (category in (
        'launcher', 'mods', 'modpacks', 'shaders',
        'servers', 'friends', 'music', 'other'
    )),
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    created_at timestamptz not null default now()
);

create table if not exists public.launcher_suggestion_votes (
    suggestion_id uuid not null references public.launcher_suggestions(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (suggestion_id, user_id)
);

create table if not exists public.launcher_moderation_events (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    context text not null check (context in ('suggestion', 'chat')),
    attempted_text text not null,
    review_status text not null default 'pending' check (review_status in ('pending', 'reviewed', 'dismissed')),
    created_at timestamptz not null default now(),
    reviewed_at timestamptz,
    moderator_note text
);

create table if not exists public.launcher_admins (
    user_id uuid primary key references auth.users(id) on delete cascade,
    role text not null check (role in ('owner', 'moderator')),
    created_at timestamptz not null default now()
);

create table if not exists public.launcher_social_suspensions (
    user_id uuid primary key references auth.users(id) on delete cascade,
    suspended_by uuid references auth.users(id) on delete set null,
    reason text not null check (char_length(btrim(reason)) between 1 and 500),
    suspended_at timestamptz not null default now()
);

create index if not exists launcher_suggestions_status_created_idx
    on public.launcher_suggestions (status, created_at desc);
create index if not exists launcher_suggestion_votes_suggestion_idx
    on public.launcher_suggestion_votes (suggestion_id);

alter table public.launcher_suggestions enable row level security;
alter table public.launcher_suggestion_votes enable row level security;
alter table public.launcher_moderation_events enable row level security;
alter table public.launcher_admins enable row level security;
alter table public.launcher_social_suspensions enable row level security;
alter table public.profiles enable row level security;
alter table public.friend_requests enable row level security;
alter table public.messages enable row level security;
revoke all on public.launcher_admins from anon, authenticated;
grant all on public.launcher_admins to service_role;
revoke all on public.launcher_social_suspensions from anon, authenticated;
grant all on public.launcher_social_suspensions to service_role;

create or replace function public.launcher_is_social_suspended(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.launcher_social_suspensions
        where user_id = p_user_id
    );
$$;

create or replace function public.launcher_current_user_is_suspended()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select public.launcher_is_social_suspended(auth.uid());
$$;

create or replace function public.reject_suspended_message_recipient()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if public.launcher_is_social_suspended(auth.uid())
        or public.launcher_is_social_suspended(new.sender_id)
        or public.launcher_is_social_suspended(new.recipient_id) then
        raise exception using errcode = '42501', message = 'A suspended account cannot use social features';
    end if;
    return new;
end;
$$;

create or replace function public.reject_suspended_friend_request_recipient()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if public.launcher_is_social_suspended(auth.uid())
        or public.launcher_is_social_suspended(new.sender_id)
        or public.launcher_is_social_suspended(new.receiver_id) then
        raise exception using errcode = '42501', message = 'A suspended account cannot use social features';
    end if;
    return new;
end;
$$;

create or replace function public.respond_to_friend_request(
    p_request_id uuid,
    p_accept boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null then
        raise exception using errcode = '42501', message = 'Authentication required';
    end if;
    if p_accept is null then
        raise exception using errcode = '22023', message = 'Invalid friend request response';
    end if;

    update public.friend_requests
    set status = case when p_accept then 'accepted' else 'rejected' end
    where id = p_request_id
      and receiver_id = auth.uid()
      and status = 'pending';

    if not found then
        raise exception using errcode = 'P0002', message = 'Pending friend request not found';
    end if;
    return true;
end;
$$;

revoke all on function public.launcher_is_social_suspended(uuid) from public, anon, authenticated;
revoke all on function public.reject_suspended_message_recipient() from public, anon, authenticated;
revoke all on function public.reject_suspended_friend_request_recipient() from public, anon, authenticated;
revoke all on function public.launcher_current_user_is_suspended() from public, anon;
grant execute on function public.launcher_current_user_is_suspended() to authenticated;

drop policy if exists "Block suspended social users" on public.profiles;
create policy "Block suspended social users"
    on public.profiles as restrictive
    for all to authenticated
    using (not public.launcher_current_user_is_suspended())
    with check (not public.launcher_current_user_is_suspended());

drop policy if exists "Block suspended social users" on public.friend_requests;
create policy "Block suspended social users"
    on public.friend_requests as restrictive
    for all to authenticated
    using (not public.launcher_current_user_is_suspended())
    with check (not public.launcher_current_user_is_suspended());

drop policy if exists "Block suspended social users" on public.messages;
create policy "Block suspended social users"
    on public.messages as restrictive
    for all to authenticated
    using (not public.launcher_current_user_is_suspended())
    with check (not public.launcher_current_user_is_suspended());

drop policy if exists "Authenticated users can view social profiles" on public.profiles;
create policy "Authenticated users can view social profiles"
    on public.profiles
    for select to authenticated
    using (true);

drop policy if exists "Users can create their own social profile" on public.profiles;
create policy "Users can create their own social profile"
    on public.profiles
    for insert to authenticated
    with check (id = (select auth.uid()));

drop policy if exists "Users can update their own presence" on public.profiles;
create policy "Users can update their own presence"
    on public.profiles
    for update to authenticated
    using (id = (select auth.uid()))
    with check (id = (select auth.uid()));

drop policy if exists "Users can read their own friend requests" on public.friend_requests;
create policy "Users can read their own friend requests"
    on public.friend_requests
    for select to authenticated
    using (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()));

drop policy if exists "Users can send friend requests" on public.friend_requests;
create policy "Users can send friend requests"
    on public.friend_requests
    for insert to authenticated
    with check (
        sender_id = (select auth.uid())
        and receiver_id <> (select auth.uid())
        and status = 'pending'
    );

drop policy if exists "Users can cancel their outgoing pending requests" on public.friend_requests;
create policy "Users can cancel their outgoing pending requests"
    on public.friend_requests
    for delete to authenticated
    using (sender_id = (select auth.uid()) and status = 'pending');

drop policy if exists "Friends can read their conversation" on public.messages;
create policy "Friends can read their conversation"
    on public.messages
    for select to authenticated
    using (
        (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()))
        and exists (
            select 1
            from public.friend_requests
            where status = 'accepted'
              and (
                  (sender_id = messages.sender_id and receiver_id = messages.recipient_id)
                  or (sender_id = messages.recipient_id and receiver_id = messages.sender_id)
              )
        )
    );

drop policy if exists "Friends can send messages to each other" on public.messages;
create policy "Friends can send messages to each other"
    on public.messages
    for insert to authenticated
    with check (
        sender_id = (select auth.uid())
        and sender_id <> recipient_id
        and exists (
            select 1
            from public.friend_requests
            where status = 'accepted'
              and (
                  (sender_id = messages.sender_id and receiver_id = messages.recipient_id)
                  or (sender_id = messages.recipient_id and receiver_id = messages.sender_id)
              )
        )
    );

drop policy if exists "Block suspended social users" on public.launcher_suggestions;
create policy "Block suspended social users"
    on public.launcher_suggestions as restrictive
    for all to authenticated
    using (not public.launcher_current_user_is_suspended())
    with check (not public.launcher_current_user_is_suspended());

drop policy if exists "Block suspended social users" on public.launcher_suggestion_votes;
create policy "Block suspended social users"
    on public.launcher_suggestion_votes as restrictive
    for all to authenticated
    using (not public.launcher_current_user_is_suspended())
    with check (not public.launcher_current_user_is_suspended());

drop trigger if exists launcher_messages_suspension_filter on public.messages;
create trigger launcher_messages_suspension_filter
    before insert or update on public.messages
    for each row
    execute function public.reject_suspended_message_recipient();

drop trigger if exists launcher_friend_requests_suspension_filter on public.friend_requests;
create trigger launcher_friend_requests_suspension_filter
    before insert or update on public.friend_requests
    for each row
    execute function public.reject_suspended_friend_request_recipient();

drop policy if exists "Users can read approved or own suggestions" on public.launcher_suggestions;
create policy "Users can read approved or own suggestions"
    on public.launcher_suggestions
    for select
    to authenticated
    using (status = 'approved' or author_id = (select auth.uid()));

drop policy if exists "Users can submit pending suggestions" on public.launcher_suggestions;
create policy "Users can submit pending suggestions"
    on public.launcher_suggestions
    for insert
    to authenticated
    with check (
        author_id = (select auth.uid())
        and status = 'pending'
    );

grant select on public.launcher_suggestions to authenticated;
revoke insert on public.launcher_suggestions from authenticated;
revoke all on public.profiles, public.friend_requests, public.messages from anon, authenticated;
grant select, insert on public.profiles to authenticated;
grant update (last_seen_at) on public.profiles to authenticated;
grant select, insert, delete on public.friend_requests to authenticated;
grant select, insert on public.messages to authenticated;
grant all on public.profiles, public.friend_requests, public.messages to service_role;
grant usage on schema public to authenticated;
grant all on public.launcher_suggestions, public.launcher_suggestion_votes, public.launcher_moderation_events to service_role;

create or replace function public.contains_prohibited_language(p_content text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
    normalized text;
    prohibited_pattern text :=
        '(^|[^a-z0-9])(' ||
        'p[^a-z0-9]*u[^a-z0-9]*t[^a-z0-9]*[oa]([^a-z0-9]*s)?|' ||
        'm[^a-z0-9]*i[^a-z0-9]*e[^a-z0-9]*r[^a-z0-9]*d[^a-z0-9]*a|' ||
        'j[^a-z0-9]*o[^a-z0-9]*d[^a-z0-9]*e[^a-z0-9]*r|' ||
        'c[^a-z0-9]*a[^a-z0-9]*b[^a-z0-9]*r[^a-z0-9]*o[^a-z0-9]*n|' ||
        'c[^a-z0-9]*o[^a-z0-9]*ñ[^a-z0-9]*o|' ||
        'v[^a-z0-9]*e[^a-z0-9]*r[^a-z0-9]*g[^a-z0-9]*a|' ||
        'p[^a-z0-9]*e[^a-z0-9]*n[^a-z0-9]*d[^a-z0-9]*e[^a-z0-9]*j[^a-z0-9]*[oa]|' ||
        'c[^a-z0-9]*h[^a-z0-9]*i[^a-z0-9]*n[^a-z0-9]*g[^a-z0-9]*a[^a-z0-9]*r|' ||
        'f[^a-z0-9]*u[^a-z0-9]*c[^a-z0-9]*k|' ||
        's[^a-z0-9]*h[^a-z0-9]*i[^a-z0-9]*t|' ||
        'b[^a-z0-9]*i[^a-z0-9]*t[^a-z0-9]*c[^a-z0-9]*h|' ||
        'a[^a-z0-9]*s[^a-z0-9]*s[^a-z0-9]*h[^a-z0-9]*o[^a-z0-9]*l[^a-z0-9]*e|' ||
        'b[^a-z0-9]*a[^a-z0-9]*s[^a-z0-9]*t[^a-z0-9]*a[^a-z0-9]*r[^a-z0-9]*d' ||
        ')([^a-z0-9]|$)';
begin
    normalized := translate(
        lower(coalesce(p_content, '')),
        'áéíóúü013457@!$',
        'aeiouuoieastais'
    );
    return normalized ~ prohibited_pattern;
end;
$$;

create or replace function public.check_and_log_prohibited_content(p_content text, p_context text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_user_id uuid := auth.uid();
begin
    if current_user_id is null then
        raise exception using errcode = '42501', message = 'Authentication required';
    end if;
    if public.launcher_is_social_suspended(current_user_id) then
        raise exception using errcode = '42501', message = 'Social account is suspended';
    end if;
    if p_context is null or p_context not in ('suggestion', 'chat') then
        raise exception using errcode = '22023', message = 'Invalid content context';
    end if;
    if char_length(coalesce(p_content, '')) > 2000 then
        raise exception using errcode = '22023', message = 'Content is too long';
    end if;

    if public.contains_prohibited_language(p_content) then
        insert into public.launcher_moderation_events (user_id, context, attempted_text)
        values (current_user_id, p_context, p_content);
        return jsonb_build_object(
            'blocked', true,
            'msg', 'El texto fue bloqueado y enviado a revisión manual.'
        );
    end if;

    return jsonb_build_object('blocked', false);
end;
$$;

create or replace function public.submit_launcher_suggestion(
    p_title text,
    p_details text,
    p_category text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_user_id uuid := auth.uid();
    suggestion_id uuid;
    combined_text text;
begin
    if current_user_id is null then
        raise exception using errcode = '42501', message = 'Authentication required';
    end if;
    if public.launcher_is_social_suspended(current_user_id) then
        raise exception using errcode = '42501', message = 'Social account is suspended';
    end if;
    if char_length(btrim(coalesce(p_title, ''))) not between 5 and 80 then
        raise exception using errcode = '22023', message = 'Title must be 5 to 80 characters';
    end if;
    if char_length(btrim(coalesce(p_details, ''))) not between 10 and 500 then
        raise exception using errcode = '22023', message = 'Details must be 10 to 500 characters';
    end if;
    if p_category not in ('launcher', 'mods', 'modpacks', 'shaders', 'servers', 'friends', 'music', 'other') then
        raise exception using errcode = '22023', message = 'Invalid suggestion category';
    end if;

    combined_text := btrim(p_title) || E'\n' || btrim(p_details);
    if public.contains_prohibited_language(combined_text) then
        insert into public.launcher_moderation_events (user_id, context, attempted_text)
        values (current_user_id, 'suggestion', combined_text);
        return jsonb_build_object(
            'ok', false,
            'blocked', true,
            'msg', 'La sugerencia contiene lenguaje no permitido. Se bloqueó y quedó para revisión manual.'
        );
    end if;

    insert into public.launcher_suggestions (author_id, title, details, category)
    values (current_user_id, btrim(p_title), btrim(p_details), p_category)
    returning id into suggestion_id;

    return jsonb_build_object(
        'ok', true,
        'blocked', false,
        'id', suggestion_id,
        'msg', 'Idea enviada; aparecerá públicamente cuando sea aprobada.'
    );
end;
$$;

create or replace function public.reject_prohibited_chat_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if public.contains_prohibited_language(new.body) then
        raise exception using errcode = '23514', message = 'Message blocked by community language filter';
    end if;
    return new;
end;
$$;

drop trigger if exists launcher_messages_language_filter on public.messages;
create trigger launcher_messages_language_filter
    before insert or update of body on public.messages
    for each row
    execute function public.reject_prohibited_chat_message();

create or replace function public.get_launcher_suggestions()
returns table (
    id uuid,
    author_id uuid,
    author_username text,
    author_display_name text,
    title text,
    details text,
    category text,
    status text,
    created_at timestamptz,
    vote_count bigint,
    has_voted boolean
)
language sql
stable
security definer
set search_path = ''
as $$
    select
        s.id,
        s.author_id,
        p.username,
        p.display_name,
        s.title,
        s.details,
        s.category,
        s.status,
        s.created_at,
        count(v.user_id)::bigint,
        coalesce(bool_or(v.user_id = auth.uid()), false)
    from public.launcher_suggestions as s
    join public.profiles as p on p.id = s.author_id
    left join public.launcher_suggestion_votes as v on v.suggestion_id = s.id
    where not public.launcher_is_social_suspended(auth.uid())
      and (s.status = 'approved' or s.author_id = auth.uid())
    group by
        s.id, s.author_id, s.title, s.details, s.category, s.status, s.created_at,
        p.username, p.display_name
    order by case when s.status = 'pending' then 0 else 1 end, s.created_at desc
    limit 100;
$$;

create or replace function public.toggle_launcher_suggestion_vote(p_suggestion_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_user_id uuid := auth.uid();
begin
    if current_user_id is null then
        raise exception using errcode = '42501', message = 'Authentication required';
    end if;
    if public.launcher_is_social_suspended(current_user_id) then
        raise exception using errcode = '42501', message = 'Social account is suspended';
    end if;

    perform 1
    from public.launcher_suggestions
    where id = p_suggestion_id
      and status = 'approved'
      and author_id <> current_user_id
    for update;

    if not found then
        raise exception using errcode = '42501', message = 'Suggestion cannot be voted on';
    end if;

    if exists (
        select 1
        from public.launcher_suggestion_votes
        where suggestion_id = p_suggestion_id
          and user_id = current_user_id
    ) then
        delete from public.launcher_suggestion_votes
        where suggestion_id = p_suggestion_id
          and user_id = current_user_id;
        return false;
    end if;

    insert into public.launcher_suggestion_votes (suggestion_id, user_id)
    values (p_suggestion_id, current_user_id);
    return true;
end;
$$;

create or replace function public.get_launcher_admin_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    assigned_role text;
    pending_suggestions jsonb;
    pending_events jsonb;
    administrator_list jsonb := '[]'::jsonb;
    suspended_accounts jsonb := '[]'::jsonb;
begin
    select role into assigned_role
    from public.launcher_admins
    where user_id = auth.uid()
      and not public.launcher_is_social_suspended(auth.uid());

    if assigned_role is null then
        return jsonb_build_object('authorized', false);
    end if;

    select coalesce(
        jsonb_agg(jsonb_build_object(
            'id', suggestion.id,
            'author_id', suggestion.author_id,
            'author_username', coalesce(profile.username, 'Cuenta sin perfil'),
            'author_display_name', coalesce(profile.display_name, profile.username, 'Cuenta sin perfil'),
            'title', suggestion.title,
            'details', suggestion.details,
            'category', suggestion.category,
            'created_at', suggestion.created_at
        ) order by suggestion.created_at desc),
        '[]'::jsonb
    )
    into pending_suggestions
    from (
        select *
        from public.launcher_suggestions
        where status = 'pending'
        order by created_at desc
        limit 100
    ) as suggestion
    left join public.profiles as profile on profile.id = suggestion.author_id;

    select coalesce(
        jsonb_agg(jsonb_build_object(
            'id', moderation_event.id,
            'user_id', moderation_event.user_id,
            'username', coalesce(profile.username, 'Cuenta sin perfil'),
            'context', moderation_event.context,
            'attempted_text', moderation_event.attempted_text,
            'created_at', moderation_event.created_at
        ) order by moderation_event.created_at desc),
        '[]'::jsonb
    )
    into pending_events
    from (
        select *
        from public.launcher_moderation_events
        where review_status = 'pending'
        order by created_at desc
        limit 100
    ) as moderation_event
    left join public.profiles as profile on profile.id = moderation_event.user_id;

    if assigned_role = 'owner' then
        select coalesce(
            jsonb_agg(jsonb_build_object(
                'user_id', administrator.user_id,
                'role', administrator.role,
                'username', coalesce(profile.username, 'Cuenta sin perfil'),
                'display_name', coalesce(profile.display_name, profile.username, 'Cuenta sin perfil')
            ) order by administrator.created_at),
            '[]'::jsonb
        )
        into administrator_list
        from public.launcher_admins as administrator
        left join public.profiles as profile on profile.id = administrator.user_id;

        select coalesce(
            jsonb_agg(jsonb_build_object(
                'user_id', suspension.user_id,
                'username', coalesce(profile.username, 'Cuenta sin perfil'),
                'reason', suspension.reason,
                'suspended_at', suspension.suspended_at
            ) order by suspension.suspended_at desc),
            '[]'::jsonb
        )
        into suspended_accounts
        from public.launcher_social_suspensions as suspension
        left join public.profiles as profile on profile.id = suspension.user_id;
    end if;

    return jsonb_build_object(
        'authorized', true,
        'role', assigned_role,
        'pending_suggestions', pending_suggestions,
        'pending_events', pending_events,
        'administrators', administrator_list,
        'suspended_accounts', suspended_accounts
    );
end;
$$;

create or replace function public.admin_set_launcher_suggestion_status(
    p_suggestion_id uuid,
    p_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not exists (
        select 1 from public.launcher_admins
        where user_id = auth.uid()
          and not public.launcher_is_social_suspended(auth.uid())
    ) then
        raise exception using errcode = '42501', message = 'Administrator access required';
    end if;
    if p_status is null or p_status not in ('approved', 'rejected') then
        raise exception using errcode = '22023', message = 'Invalid suggestion status';
    end if;

    update public.launcher_suggestions
    set status = p_status
    where id = p_suggestion_id and status = 'pending';
    if not found then
        raise exception using errcode = 'P0002', message = 'Pending suggestion not found';
    end if;
    return true;
end;
$$;

create or replace function public.admin_review_launcher_event(
    p_event_id uuid,
    p_review_status text,
    p_moderator_note text default ''
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not exists (
        select 1 from public.launcher_admins
        where user_id = auth.uid()
          and not public.launcher_is_social_suspended(auth.uid())
    ) then
        raise exception using errcode = '42501', message = 'Administrator access required';
    end if;
    if p_review_status is null or p_review_status not in ('reviewed', 'dismissed') then
        raise exception using errcode = '22023', message = 'Invalid moderation status';
    end if;
    if char_length(coalesce(p_moderator_note, '')) > 500 then
        raise exception using errcode = '22023', message = 'Moderator note is too long';
    end if;

    update public.launcher_moderation_events
    set review_status = p_review_status,
        reviewed_at = now(),
        moderator_note = nullif(btrim(coalesce(p_moderator_note, '')), '')
    where id = p_event_id and review_status = 'pending';
    if not found then
        raise exception using errcode = 'P0002', message = 'Pending moderation event not found';
    end if;
    return true;
end;
$$;

create or replace function public.admin_set_launcher_moderator(
    p_user_id uuid,
    p_is_moderator boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not exists (
        select 1 from public.launcher_admins
        where user_id = auth.uid()
          and role = 'owner'
          and not public.launcher_is_social_suspended(auth.uid())
    ) then
        raise exception using errcode = '42501', message = 'Owner access required';
    end if;
    if p_user_id is null or p_user_id = auth.uid() or p_is_moderator is null then
        raise exception using errcode = '22023', message = 'Invalid moderator account';
    end if;
    if exists (
        select 1 from public.launcher_admins
        where user_id = p_user_id and role = 'owner'
    ) then
        raise exception using errcode = '42501', message = 'Owner roles cannot be changed here';
    end if;

    if p_is_moderator then
        if public.launcher_is_social_suspended(p_user_id) then
            raise exception using errcode = '22023', message = 'Suspended accounts cannot be moderators';
        end if;
        insert into public.launcher_admins (user_id, role)
        values (p_user_id, 'moderator')
        on conflict (user_id) do update set role = 'moderator';
    else
        delete from public.launcher_admins
        where user_id = p_user_id and role = 'moderator';
        if not found then
            raise exception using errcode = 'P0002', message = 'Moderator account not found';
        end if;
    end if;
    return true;
end;
$$;

create or replace function public.admin_set_launcher_social_suspension(
    p_user_id uuid,
    p_suspended boolean,
    p_reason text default ''
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    clean_reason text := btrim(coalesce(p_reason, ''));
begin
    if not exists (
        select 1 from public.launcher_admins
        where user_id = auth.uid()
          and role = 'owner'
          and not public.launcher_is_social_suspended(auth.uid())
    ) then
        raise exception using errcode = '42501', message = 'Owner access required';
    end if;
    if p_user_id is null or p_user_id = auth.uid() or p_suspended is null then
        raise exception using errcode = '22023', message = 'Invalid account suspension request';
    end if;
    if exists (
        select 1 from public.launcher_admins
        where user_id = p_user_id and role = 'owner'
    ) then
        raise exception using errcode = '42501', message = 'Owner accounts cannot be suspended here';
    end if;

    if p_suspended then
        if char_length(clean_reason) not between 1 and 500 then
            raise exception using errcode = '22023', message = 'A reason from 1 to 500 characters is required';
        end if;
        insert into public.launcher_social_suspensions (user_id, suspended_by, reason)
        values (p_user_id, auth.uid(), clean_reason)
        on conflict (user_id) do update
        set suspended_by = auth.uid(),
            reason = excluded.reason,
            suspended_at = now();
    else
        delete from public.launcher_social_suspensions
        where user_id = p_user_id;
    end if;
    return true;
end;
$$;

revoke all on function public.contains_prohibited_language(text) from public, anon, authenticated;
revoke all on function public.respond_to_friend_request(uuid, boolean) from public, anon;
revoke all on function public.check_and_log_prohibited_content(text, text) from public, anon;
revoke all on function public.submit_launcher_suggestion(text, text, text) from public, anon;
revoke all on function public.reject_prohibited_chat_message() from public, anon, authenticated;
revoke all on function public.get_launcher_suggestions() from public, anon;
revoke all on function public.toggle_launcher_suggestion_vote(uuid) from public, anon;
revoke all on function public.get_launcher_admin_dashboard() from public, anon;
revoke all on function public.admin_set_launcher_suggestion_status(uuid, text) from public, anon;
revoke all on function public.admin_review_launcher_event(uuid, text, text) from public, anon;
revoke all on function public.admin_set_launcher_moderator(uuid, boolean) from public, anon;
revoke all on function public.admin_set_launcher_social_suspension(uuid, boolean, text) from public, anon;
grant execute on function public.check_and_log_prohibited_content(text, text) to authenticated;
grant execute on function public.respond_to_friend_request(uuid, boolean) to authenticated;
grant execute on function public.submit_launcher_suggestion(text, text, text) to authenticated;
grant execute on function public.get_launcher_suggestions() to authenticated;
grant execute on function public.toggle_launcher_suggestion_vote(uuid) to authenticated;
grant execute on function public.get_launcher_admin_dashboard() to authenticated;
grant execute on function public.admin_set_launcher_suggestion_status(uuid, text) to authenticated;
grant execute on function public.admin_review_launcher_event(uuid, text, text) to authenticated;
grant execute on function public.admin_set_launcher_moderator(uuid, boolean) to authenticated;
grant execute on function public.admin_set_launcher_social_suspension(uuid, boolean, text) to authenticated;

-- After running this migration, create your owner row with your Supabase Auth user UUID:
-- insert into public.launcher_admins (user_id, role) values ('YOUR-AUTH-USER-UUID', 'owner');
