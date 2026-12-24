-- Even Keys: the database is the referee.
--
-- Housemates send sealed bids. No browser may read a bid that isn't its own,
-- not even the browser of the person who set the house up. So the tables have
-- row level security on, no policies and no grants: the Data API cannot return
-- a single row from them. The only way in is the six functions at the bottom,
-- and each returns no more than its caller may see.
--
-- Nobody signs in. A house is found by an unguessable code, and a person is
-- known by a random secret that their own browser made. Only the SHA-256 hash
-- of a secret is stored.

create schema private;

create table public.houses (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null check (length(name) between 1 and 40),
  rent        integer not null check (rent between 100 and 50000),   -- whole dollars a month
  owner_hash  bytea not null,
  result      jsonb,                                                 -- null until the last bid is sealed
  created_at  timestamptz not null default now()
);
create index houses_created_at_idx on public.houses (created_at);

create table public.rooms (
  id        uuid primary key default gen_random_uuid(),
  house_id  uuid not null references public.houses (id) on delete cascade,
  position  smallint not null,
  name      text not null check (length(name) between 1 and 40),
  size      integer not null check (size between 20 and 2000),       -- square feet, for the drawing only
  features  text[] not null default '{}' check (features <@ array['bath', 'closet', 'balcony', 'light']),
  unique (house_id, position)
);

create table public.seats (
  id           uuid primary key default gen_random_uuid(),
  house_id     uuid not null references public.houses (id) on delete cascade,
  position     smallint not null,
  name         text not null check (length(name) between 1 and 40),
  secret_hash  bytea,                                                -- null until someone takes the name
  sealed_at    timestamptz,
  unique (house_id, position)
);

create table public.bids (
  seat_id  uuid not null references public.seats (id) on delete cascade,
  room_id  uuid not null references public.rooms (id) on delete cascade,
  worth    integer not null check (worth >= 0),                      -- whole dollars a month
  primary key (seat_id, room_id)
);
create index bids_room_id_idx on public.bids (room_id);

alter table public.houses enable row level security;
alter table public.rooms  enable row level security;
alter table public.seats  enable row level security;
alter table public.bids   enable row level security;
revoke all on public.houses, public.rooms, public.seats, public.bids from public, anon, authenticated;


-- Helpers. The Data API serves only `public`, so nothing in `private` can be called from outside.

create function private.hash(p_secret text) returns bytea
  language sql immutable set search_path = ''
  as $$ select sha256(convert_to(p_secret, 'UTF8')) $$;

create function private.check_secret(p_secret text) returns void
  language plpgsql immutable set search_path = ''
  as $$
begin
  if p_secret is null or length(p_secret) not between 32 and 128 then
    raise exception 'BAD_REQUEST';
  end if;
end $$;

-- Ten characters from 32 easy-to-read ones: 50 random bits.
create function private.new_code() returns text
  language sql volatile set search_path = ''
  as $$
  select string_agg(substr('23456789abcdefghijkmnpqrstuvwxyz', get_byte(h.b, i) % 32 + 1, 1), '' order by i)
  from (select sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')) as b) h,
       generate_series(0, 9) i
$$;

-- The fair split. The same algorithm as src/lib/fair.ts, which explains it;
-- tests/database.test.ts checks that the two agree to the cent.
-- worth is n rows (people) by n columns (rooms), in whole dollars.
create function private.fair_split(worth integer[], p_rent integer) returns jsonb
  language plpgsql immutable set search_path = ''
  as $$
declare
  n        integer := array_length(worth, 1);
  total    bigint := p_rent * 100;
  best     bigint[] := array_fill(-1::bigint, array[(1 << array_length(worth, 1))]);  -- best[mask + 1]
  pick     integer[] := array_fill(0, array[(1 << array_length(worth, 1))]);
  room     integer[] := array_fill(0, array[array_length(worth, 1)]);
  chain    bigint[] := array_fill(0::bigint, array[array_length(worth, 1), array_length(worth, 1)]);
  lead     bigint[] := array_fill(0::bigint, array[array_length(worth, 1)]);
  pay      bigint[] := array_fill(0::bigint, array[array_length(worth, 1)]);
  mask     integer;
  person   integer;
  value    bigint;
  surplus  bigint := 0;
  spare    bigint := 0;
  swaps    integer := 0;
begin
  -- 1. Give out the rooms so the total worth is largest.
  best[1] := 0;
  for mask in 1 .. (1 << n) - 1 loop
    person := bit_count(mask::bit(8));
    for r in 1 .. n loop
      if mask & (1 << (r - 1)) <> 0 then
        value := best[(mask # (1 << (r - 1))) + 1] + worth[person][r] * 100;
        if value > best[mask + 1] then
          best[mask + 1] := value;
          pick[mask + 1] := r;
        end if;
      end if;
    end loop;
  end loop;
  mask := (1 << n) - 1;
  for i in reverse n .. 1 loop
    room[i] := pick[mask + 1];
    mask := mask # (1 << (room[i] - 1));
  end loop;

  -- 2. How far ahead of each other person must everyone come out, chained.
  for i in 1 .. n loop
    for j in 1 .. n loop
      if i <> j then
        chain[i][j] := (worth[i][room[j]] - worth[j][room[j]]) * 100;
      end if;
    end loop;
  end loop;
  for k in 1 .. n loop
    for i in 1 .. n loop
      for j in 1 .. n loop
        chain[i][j] := greatest(chain[i][j], chain[i][k] + chain[k][j]);
      end loop;
    end loop;
  end loop;

  -- 3. The rent for each person, exact in n-ths of a cent and then rounded.
  for i in 1 .. n loop
    lead[i] := 0;
    for j in 1 .. n loop
      lead[i] := greatest(lead[i], chain[i][j]);
    end loop;
    surplus := surplus + worth[i][room[i]] * 100 - lead[i];
  end loop;
  surplus := surplus - total;
  spare := total;
  for i in 1 .. n loop
    pay[i] := floor((n * (worth[i][room[i]] * 100 - lead[i]) - surplus)::numeric / n);
    spare := spare - pay[i];
  end loop;
  for i in 1 .. spare::integer loop
    pay[i] := pay[i] + 1;
  end loop;

  for i in 1 .. n loop
    for r in 1 .. n loop
      if worth[i][r] > worth[i][room[i]] then
        swaps := swaps + 1;
        exit;
      end if;
    end loop;
  end loop;

  return jsonb_build_object('rooms', to_jsonb(room), 'cents', to_jsonb(pay), 'evenSplitSwaps', swaps);
end $$;

-- What one caller may see of a house: names, progress, the result once there
-- is one, and their own bids. Never anyone else's.
create function private.house_view(p_house public.houses, p_secret text) returns jsonb
  language sql stable set search_path = ''
  as $$
  with me as (
    select s.id, s.sealed_at from public.seats s
    where s.house_id = p_house.id and p_secret is not null and s.secret_hash = private.hash(p_secret)
  )
  select jsonb_build_object(
    'code', p_house.code,
    'name', p_house.name,
    'rent', p_house.rent,
    'rooms', (select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'size', r.size, 'features', r.features)
                               order by r.position)
              from public.rooms r where r.house_id = p_house.id),
    'seats', (select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'claimed', s.secret_hash is not null,
                                                  'sealed', s.sealed_at is not null) order by s.position)
              from public.seats s where s.house_id = p_house.id),
    'me', (select id from me),
    'isOwner', p_secret is not null and p_house.owner_hash = private.hash(p_secret),
    'myBids', (select jsonb_object_agg(b.room_id, b.worth) from public.bids b join me on me.id = b.seat_id),
    'result', p_house.result
  )
$$;


-- The functions the app calls. One browser secret per house does two jobs: it
-- marks the owner, and it marks the one seat that browser has taken.

create function public.create_house(p_name text, p_rent integer, p_rooms jsonb, p_people jsonb, p_secret text)
  returns jsonb
  language plpgsql volatile security definer set search_path = ''
  as $$
declare
  h public.houses;
  n integer;
begin
  perform private.check_secret(p_secret);
  if jsonb_typeof(p_rooms) is distinct from 'array' or jsonb_typeof(p_people) is distinct from 'array' then
    raise exception 'BAD_REQUEST';
  end if;
  n := jsonb_array_length(p_people);
  if n not between 2 and 6 or jsonb_array_length(p_rooms) <> n then
    raise exception 'BAD_REQUEST';
  end if;
  if (select count(distinct lower(btrim(value))) from jsonb_array_elements_text(p_people)) <> n then
    raise exception 'BAD_REQUEST';
  end if;

  -- There is no scheduler on the backend, so each new house sweeps out the old ones.
  delete from public.houses where created_at < now() - interval '60 days';
  -- The free plan has no rate limiting. This caps what a script could store.
  if (select count(*) from public.houses where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'BUSY';
  end if;

  insert into public.houses (code, name, rent, owner_hash)
    values (private.new_code(), btrim(p_name), p_rent, private.hash(p_secret))
    returning * into h;
  insert into public.rooms (house_id, position, name, size, features)
    select h.id, o, btrim(r ->> 'name'), (r ->> 'size')::integer,
           array(select jsonb_array_elements_text(coalesce(r -> 'features', '[]')))
    from jsonb_array_elements(p_rooms) with ordinality as t (r, o);
  insert into public.seats (house_id, position, name)
    select h.id, o, btrim(p) from jsonb_array_elements_text(p_people) with ordinality as t (p, o);

  return private.house_view(h, p_secret);
exception
  when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
    raise exception 'BAD_REQUEST';
end $$;

create function public.get_house(p_code text, p_secret text default null) returns jsonb
  language plpgsql stable security definer set search_path = ''
  as $$
declare h public.houses;
begin
  select * into h from public.houses where code = p_code;
  if not found then raise exception 'HOUSE_NOT_FOUND'; end if;
  return private.house_view(h, p_secret);
end $$;

create function public.claim_seat(p_code text, p_seat uuid, p_secret text) returns jsonb
  language plpgsql volatile security definer set search_path = ''
  as $$
declare h public.houses;
begin
  perform private.check_secret(p_secret);
  select * into h from public.houses where code = p_code for update;
  if not found then raise exception 'HOUSE_NOT_FOUND'; end if;
  if exists (select 1 from public.seats where house_id = h.id and secret_hash = private.hash(p_secret) and id <> p_seat) then
    raise exception 'ALREADY_SEATED';
  end if;
  update public.seats set secret_hash = private.hash(p_secret)
    where id = p_seat and house_id = h.id and (secret_hash is null or secret_hash = private.hash(p_secret));
  if not found then raise exception 'SEAT_TAKEN'; end if;
  return private.house_view(h, p_secret);
end $$;

-- Seals one person's bids. The last one in opens the envelopes: the split is
-- worked out in the same transaction, here, so the bids never leave the database.
create function public.seal_bids(p_code text, p_secret text, p_bids jsonb) returns jsonb
  language plpgsql volatile security definer set search_path = ''
  as $$
declare
  h      public.houses;
  me     public.seats;
  worth  integer[];
  split  jsonb;
begin
  -- The row lock makes two people sealing at once take turns, so exactly one is last.
  select * into h from public.houses where code = p_code for update;
  if not found then raise exception 'HOUSE_NOT_FOUND'; end if;
  select * into me from public.seats where house_id = h.id and secret_hash = private.hash(p_secret);
  if not found then raise exception 'NOT_SEATED'; end if;
  if me.sealed_at is not null then raise exception 'ALREADY_SEALED'; end if;
  if jsonb_typeof(p_bids) is distinct from 'object' then raise exception 'BAD_REQUEST'; end if;

  insert into public.bids (seat_id, room_id, worth)
    select me.id, r.id, (p_bids ->> r.id::text)::integer from public.rooms r where r.house_id = h.id;
  if (select sum(b.worth) from public.bids b where b.seat_id = me.id) <> h.rent then
    raise exception 'BIDS_DONT_ADD_UP';
  end if;
  update public.seats set sealed_at = now() where id = me.id;

  if not exists (select 1 from public.seats where house_id = h.id and sealed_at is null) then
    select array_agg(line order by position) into worth from (
      select s.position, array_agg(b.worth order by r.position) as line
      from public.seats s join public.bids b on b.seat_id = s.id join public.rooms r on r.id = b.room_id
      where s.house_id = h.id group by s.position
    ) t;
    split := private.fair_split(worth, h.rent);
    update public.houses set result = jsonb_build_object(
      'evenSplitSwaps', split -> 'evenSplitSwaps',
      'assignments', (
        select jsonb_agg(jsonb_build_object('seatId', s.id, 'roomId', r.id,
                                            'cents', split -> 'cents' -> (s.position - 1)) order by s.position)
        from public.seats s
        join public.rooms r on r.house_id = h.id and r.position = (split -> 'rooms' ->> (s.position - 1))::integer
        where s.house_id = h.id))
    where id = h.id returning * into h;
  end if;
  return private.house_view(h, p_secret);
exception
  when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
    raise exception 'BAD_REQUEST';
end $$;

-- For a lost phone or a name taken by mistake. The owner can empty a seat,
-- which also destroys its bids, but can never read them.
create function public.release_seat(p_code text, p_seat uuid, p_secret text) returns jsonb
  language plpgsql volatile security definer set search_path = ''
  as $$
declare h public.houses;
begin
  select * into h from public.houses where code = p_code for update;
  if not found then raise exception 'HOUSE_NOT_FOUND'; end if;
  if h.owner_hash is distinct from private.hash(p_secret) then raise exception 'NOT_OWNER'; end if;
  if h.result is not null then raise exception 'ALREADY_SETTLED'; end if;
  delete from public.bids b using public.seats s where s.id = b.seat_id and s.id = p_seat and s.house_id = h.id;
  update public.seats set secret_hash = null, sealed_at = null where id = p_seat and house_id = h.id;
  return private.house_view(h, p_secret);
end $$;

create function public.delete_house(p_code text, p_secret text) returns boolean
  language plpgsql volatile security definer set search_path = ''
  as $$
begin
  delete from public.houses where code = p_code and owner_hash = private.hash(p_secret);
  if not found then raise exception 'NOT_OWNER'; end if;
  return true;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function
  public.create_house(text, integer, jsonb, jsonb, text), public.get_house(text, text),
  public.claim_seat(text, uuid, text), public.seal_bids(text, text, jsonb),
  public.release_seat(text, uuid, text), public.delete_house(text, text) from public;
grant execute on function
  public.create_house(text, integer, jsonb, jsonb, text), public.get_house(text, text),
  public.claim_seat(text, uuid, text), public.seal_bids(text, text, jsonb),
  public.release_seat(text, uuid, text), public.delete_house(text, text) to anon, authenticated;
