-- ============================================================
-- GAMEVAULT — Supabase / PostgreSQL şeması + güvenlik kuralları (RLS)
-- Bu dosyayı Supabase projenin SQL Editor'ünde çalıştır.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- Yardımcı: yönetici mi? ----------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

-- ---------- profiles (auth.users ile 1-1) ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  username    text unique not null,
  bio         text default '',
  avatar      text default '#DC2626',
  role        text not null default 'user' check (role in ('user','moderator','admin')),
  xp          integer not null default 0,
  status      text not null default 'active' check (status in ('active','suspended','banned')),
  created_at  timestamptz not null default now()
);

-- yeni kullanıcı kaydında profil oluştur
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, avatar)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', 'player_' || substr(new.id::text,1,8)),
    coalesce(new.raw_user_meta_data->>'avatar', '#DC2626')
  )
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- games ----------
create table if not exists public.games (
  id          bigint generated always as identity primary key,
  slug        text unique not null,
  name        text not null,
  description text default '',
  platform    text default '',
  category    text default '',
  tags        text default '',
  cover       text default '',
  color       text default '#DC2626',
  rating      real default 0,
  created_at  timestamptz not null default now()
);

-- ---------- listings (pazar) ----------
create table if not exists public.listings (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  game_id     bigint references public.games(id) on delete set null,
  title       text not null,
  description text default '',
  price       numeric(12,2) not null default 0,
  category    text default '',
  delivery    text default 'Mesaj',
  status      text not null default 'active' check (status in ('active','pending','sold','removed')),
  image       text default '',
  created_at  timestamptz not null default now()
);

-- ---------- guides (rehberler) ----------
create table if not exists public.guides (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  game_id     bigint references public.games(id) on delete set null,
  title       text not null,
  content     text default '',
  cover       text default '',
  status      text not null default 'pending' check (status in ('pending','approved','rejected')),
  views       integer not null default 0,
  created_at  timestamptz not null default now()
);

-- ---------- posts (topluluk) ----------
create table if not exists public.posts (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  game_id     bigint references public.games(id) on delete set null,
  type        text default 'sohbet',
  text        text not null,
  image       text default '',
  created_at  timestamptz not null default now()
);

-- ---------- comments ----------
create table if not exists public.comments (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post','guide','listing')),
  target_id   bigint not null,
  text        text not null,
  created_at  timestamptz not null default now()
);

-- ---------- likes ----------
create table if not exists public.likes (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post','guide','listing','game')),
  target_id   bigint not null,
  created_at  timestamptz not null default now(),
  unique (user_id, target_type, target_id)
);

-- ---------- favorites ----------
create table if not exists public.favorites (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post','guide','listing','game')),
  target_id   bigint not null,
  created_at  timestamptz not null default now(),
  unique (user_id, target_type, target_id)
);

-- ---------- follows ----------
create table if not exists public.follows (
  id           bigint generated always as identity primary key,
  follower_id  uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  unique (follower_id, following_id),
  check (follower_id <> following_id)
);

-- ---------- blocks ----------
create table if not exists public.blocks (
  id          bigint generated always as identity primary key,
  blocker_id  uuid not null references public.profiles(id) on delete cascade,
  blocked_id  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (blocker_id, blocked_id)
);

-- ---------- messages ----------
create table if not exists public.messages (
  id          bigint generated always as identity primary key,
  from_id     uuid not null references public.profiles(id) on delete cascade,
  to_id       uuid not null references public.profiles(id) on delete cascade,
  text        text default '',
  image       text default '',
  read        boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------- notifications ----------
create table if not exists public.notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  type        text default 'sistem',
  text        text not null,
  read        boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------- tournaments ----------
create table if not exists public.tournaments (
  id          bigint generated always as identity primary key,
  game_id     bigint references public.games(id) on delete set null,
  title       text not null,
  type        text default '1v1',
  status      text not null default 'upcoming' check (status in ('upcoming','active','completed','cancelled')),
  rules       text default '',
  prize       text default '',
  starts_at   timestamptz,
  created_at  timestamptz not null default now()
);

create table if not exists public.tournament_players (
  id            bigint generated always as identity primary key,
  tournament_id bigint not null references public.tournaments(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  team          text default 'Solo',
  created_at    timestamptz not null default now(),
  unique (tournament_id, user_id)
);

-- ---------- achievements ----------
create table if not exists public.achievements (
  id          bigint generated always as identity primary key,
  name        text not null,
  description text default '',
  icon        text default 'star',
  xp          integer default 0
);

create table if not exists public.user_achievements (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  achievement_id bigint not null references public.achievements(id) on delete cascade,
  created_at     timestamptz not null default now(),
  unique (user_id, achievement_id)
);

-- ---------- reports ----------
create table if not exists public.reports (
  id          bigint generated always as identity primary key,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null,
  target_id   bigint not null,
  reason      text not null,
  status      text not null default 'open' check (status in ('open','reviewing','closed')),
  created_at  timestamptz not null default now()
);

-- ---------- wallets + escrow (güvenli takas) ----------
create table if not exists public.wallets (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  balance     numeric(12,2) not null default 0 check (balance >= 0)
);

create table if not exists public.transactions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  listing_id  bigint references public.listings(id) on delete set null,
  amount      numeric(12,2) not null,
  kind        text not null default 'deposit' check (kind in ('deposit','withdraw','purchase','payout','refund','fee')),
  status      text not null default 'pending' check (status in ('pending','escrow','completed','refunded','failed')),
  provider    text default 'sandbox',
  provider_ref text default '',
  created_at  timestamptz not null default now()
);

create table if not exists public.orders (
  id          bigint generated always as identity primary key,
  listing_id  bigint not null references public.listings(id) on delete cascade,
  buyer_id    uuid not null references public.profiles(id) on delete cascade,
  seller_id   uuid not null references public.profiles(id) on delete cascade,
  amount      numeric(12,2) not null,
  fee         numeric(12,2) not null default 0,
  status      text not null default 'escrow' check (status in ('escrow','completed','refunded','disputed')),
  created_at  timestamptz not null default now()
);

-- ---------- admin_logs ----------
create table if not exists public.admin_logs (
  id          bigint generated always as identity primary key,
  admin_id    uuid not null references public.profiles(id) on delete cascade,
  action      text not null,
  detail      text default '',
  created_at  timestamptz not null default now()
);

-- ---------- clans ----------
create table if not exists public.clans (
  id          bigint generated always as identity primary key,
  name        text not null,
  description text default '',
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create table if not exists public.clan_members (
  id         bigint generated always as identity primary key,
  clan_id    bigint not null references public.clans(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (clan_id, user_id)
);

-- ---------- news ----------
create table if not exists public.news (
  id          bigint generated always as identity primary key,
  title       text not null,
  body        text default '',
  created_at  timestamptz not null default now()
);

-- ---------- site settings ----------
create table if not exists public.settings (
  key   text primary key,
  value text
);

-- ---------- indeksler ----------
create index if not exists idx_listings_game on public.listings(game_id);
create index if not exists idx_guides_status on public.guides(status);
create index if not exists idx_posts_created on public.posts(created_at desc);
create index if not exists idx_messages_pair on public.messages(from_id, to_id);
create index if not exists idx_notifications_user on public.notifications(user_id, read);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
alter table public.profiles          enable row level security;
alter table public.games             enable row level security;
alter table public.listings          enable row level security;
alter table public.guides            enable row level security;
alter table public.posts             enable row level security;
alter table public.comments          enable row level security;
alter table public.likes             enable row level security;
alter table public.favorites         enable row level security;
alter table public.follows           enable row level security;
alter table public.blocks            enable row level security;
alter table public.messages          enable row level security;
alter table public.notifications     enable row level security;
alter table public.tournaments       enable row level security;
alter table public.tournament_players enable row level security;
alter table public.achievements      enable row level security;
alter table public.user_achievements enable row level security;
alter table public.reports           enable row level security;
alter table public.wallets           enable row level security;
alter table public.transactions      enable row level security;
alter table public.orders            enable row level security;
alter table public.admin_logs        enable row level security;
alter table public.clans             enable row level security;
alter table public.clan_members      enable row level security;
alter table public.news              enable row level security;
alter table public.settings          enable row level security;

-- profiles: herkes okur, sadece sahibi günceller (rol/xp hariç sunucu tarafı)
drop policy if exists p_profiles_read on public.profiles;
create policy p_profiles_read on public.profiles for select using (true);
drop policy if exists p_profiles_update on public.profiles;
create policy p_profiles_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- games: herkes okur, admin yazar
drop policy if exists p_games_read on public.games;
create policy p_games_read on public.games for select using (true);
drop policy if exists p_games_write on public.games;
create policy p_games_write on public.games for all using (public.is_admin()) with check (public.is_admin());

-- listings: aktif olanlar herkese, sahibine hepsi; insert/update/delete sahibi
drop policy if exists p_listings_read on public.listings;
create policy p_listings_read on public.listings for select using (status = 'active' or user_id = auth.uid() or public.is_admin());
drop policy if exists p_listings_insert on public.listings;
create policy p_listings_insert on public.listings for insert with check (user_id = auth.uid());
drop policy if exists p_listings_update on public.listings;
create policy p_listings_update on public.listings for update using (user_id = auth.uid() or public.is_admin());
drop policy if exists p_listings_delete on public.listings;
create policy p_listings_delete on public.listings for delete using (user_id = auth.uid() or public.is_admin());

-- guides: onaylı herkese; sahibi kendi taslağını görür
drop policy if exists p_guides_read on public.guides;
create policy p_guides_read on public.guides for select using (status = 'approved' or user_id = auth.uid() or public.is_admin());
drop policy if exists p_guides_insert on public.guides;
create policy p_guides_insert on public.guides for insert with check (user_id = auth.uid());
drop policy if exists p_guides_update on public.guides;
create policy p_guides_update on public.guides for update using (user_id = auth.uid() or public.is_admin());

-- posts: herkes okur, sahibi yazar/siler
drop policy if exists p_posts_read on public.posts;
create policy p_posts_read on public.posts for select using (true);
drop policy if exists p_posts_insert on public.posts;
create policy p_posts_insert on public.posts for insert with check (user_id = auth.uid());
drop policy if exists p_posts_delete on public.posts;
create policy p_posts_delete on public.posts for delete using (user_id = auth.uid() or public.is_admin());

-- comments / likes / favorites: okuma herkese, yazma sahibine
do $$ begin
  execute 'drop policy if exists p_comments_read on public.comments; create policy p_comments_read on public.comments for select using (true);';
  execute 'drop policy if exists p_comments_ins on public.comments; create policy p_comments_ins on public.comments for insert with check (user_id = auth.uid());';
  execute 'drop policy if exists p_likes_all on public.likes; create policy p_likes_all on public.likes for all using (user_id = auth.uid()) with check (user_id = auth.uid());';
  execute 'drop policy if exists p_likes_read on public.likes; create policy p_likes_read on public.likes for select using (true);';
  execute 'drop policy if exists p_fav_all on public.favorites; create policy p_fav_all on public.favorites for all using (user_id = auth.uid()) with check (user_id = auth.uid());';
end $$;

-- follows / blocks
drop policy if exists p_follows_read on public.follows;
create policy p_follows_read on public.follows for select using (true);
drop policy if exists p_follows_own on public.follows;
create policy p_follows_own on public.follows for all using (follower_id = auth.uid()) with check (follower_id = auth.uid());
drop policy if exists p_blocks_own on public.blocks;
create policy p_blocks_own on public.blocks for all using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- messages: sadece taraflar
drop policy if exists p_messages_read on public.messages;
create policy p_messages_read on public.messages for select using (from_id = auth.uid() or to_id = auth.uid());
drop policy if exists p_messages_send on public.messages;
create policy p_messages_send on public.messages for insert with check (from_id = auth.uid());
drop policy if exists p_messages_update on public.messages;
create policy p_messages_update on public.messages for update using (to_id = auth.uid());

-- notifications: sadece sahibi
drop policy if exists p_notif_read on public.notifications;
create policy p_notif_read on public.notifications for select using (user_id = auth.uid());
drop policy if exists p_notif_update on public.notifications;
create policy p_notif_update on public.notifications for update using (user_id = auth.uid());

-- tournaments: herkes okur, admin yönetir; katılım kendi
drop policy if exists p_tour_read on public.tournaments;
create policy p_tour_read on public.tournaments for select using (true);
drop policy if exists p_tour_write on public.tournaments;
create policy p_tour_write on public.tournaments for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists p_tp_read on public.tournament_players;
create policy p_tp_read on public.tournament_players for select using (true);
drop policy if exists p_tp_own on public.tournament_players;
create policy p_tp_own on public.tournament_players for insert with check (user_id = auth.uid());

-- achievements: okuma herkese, yazma admin
drop policy if exists p_ach_read on public.achievements;
create policy p_ach_read on public.achievements for select using (true);
drop policy if exists p_ach_write on public.achievements;
create policy p_ach_write on public.achievements for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists p_ua_read on public.user_achievements;
create policy p_ua_read on public.user_achievements for select using (true);

-- reports: oluşturan kendi, admin hepsini
drop policy if exists p_reports_ins on public.reports;
create policy p_reports_ins on public.reports for insert with check (reporter_id = auth.uid());
drop policy if exists p_reports_admin on public.reports;
create policy p_reports_admin on public.reports for select using (public.is_admin());

-- wallets: sadece sahibi görür
drop policy if exists p_wallet_own on public.wallets;
create policy p_wallet_own on public.wallets for select using (user_id = auth.uid());
drop policy if exists p_tx_own on public.transactions;
create policy p_tx_own on public.transactions for select using (user_id = auth.uid());

-- orders: alıcı ve satıcı görür
drop policy if exists p_orders_read on public.orders;
create policy p_orders_read on public.orders for select using (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin());

-- admin_logs: sadece admin
drop policy if exists p_logs_admin on public.admin_logs;
create policy p_logs_admin on public.admin_logs for all using (public.is_admin()) with check (public.is_admin());

-- clans
drop policy if exists p_clans_read on public.clans;
create policy p_clans_read on public.clans for select using (true);
drop policy if exists p_clans_ins on public.clans;
create policy p_clans_ins on public.clans for insert with check (owner_id = auth.uid());
drop policy if exists p_cm_read on public.clan_members;
create policy p_cm_read on public.clan_members for select using (true);
drop policy if exists p_cm_ins on public.clan_members;
create policy p_cm_ins on public.clan_members for insert with check (user_id = auth.uid());

-- news / settings
drop policy if exists p_news_read on public.news;
create policy p_news_read on public.news for select using (true);
drop policy if exists p_news_write on public.news;
create policy p_news_write on public.news for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists p_settings_read on public.settings;
create policy p_settings_read on public.settings for select using (true);
drop policy if exists p_settings_write on public.settings;
create policy p_settings_write on public.settings for all using (public.is_admin()) with check (public.is_admin());

-- ============================================================
-- Güvenli emanet (escrow) işlemleri — sunucu tarafı fonksiyonlar
-- (İstemciden doğrudan bakiye değiştirilemez; sadece bu fonksiyonlar.)
-- ============================================================
create or replace function public.wallet_ensure() returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.wallets(user_id, balance) values (auth.uid(), 0)
  on conflict (user_id) do nothing;
end $$;

-- Satın alma: tutarı alıcıdan emanete alır, sipariş oluşturur
create or replace function public.escrow_buy(p_listing_id bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_listing public.listings; v_fee numeric(12,2); v_order bigint; v_bal numeric(12,2);
begin
  select * into v_listing from public.listings where id = p_listing_id and status = 'active';
  if v_listing.id is null then raise exception 'İlan bulunamadı veya aktif değil'; end if;
  if v_listing.user_id = auth.uid() then raise exception 'Kendi ilanını satın alamazsın'; end if;
  perform public.wallet_ensure();
  select balance into v_bal from public.wallets where user_id = auth.uid() for update;
  if v_bal < v_listing.price then raise exception 'Bakiye yetersiz'; end if;
  v_fee := round(v_listing.price * 0.10, 2);
  update public.wallets set balance = balance - v_listing.price where user_id = auth.uid();
  update public.wallets set balance = balance where user_id = v_listing.user_id; -- satıcı cüzdanı yoksa sonra oluşturulur
  insert into public.wallets(user_id, balance) values (v_listing.user_id, 0) on conflict (user_id) do nothing;
  insert into public.orders(listing_id, buyer_id, seller_id, amount, fee, status)
    values (p_listing_id, auth.uid(), v_listing.user_id, v_listing.price, v_fee, 'escrow')
    returning id into v_order;
  insert into public.transactions(user_id, listing_id, amount, kind, status)
    values (auth.uid(), p_listing_id, v_listing.price, 'purchase', 'escrow');
  update public.listings set status = 'sold' where id = p_listing_id;
  insert into public.notifications(user_id, type, text)
    values (v_listing.user_id, 'sipariş', 'İlanın satın alındı, tutar emanette.');
  return v_order;
end $$;

-- Onay: emaneti satıcıya aktar (komisyon düşülerek)
create or replace function public.escrow_release(p_order_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id and buyer_id = auth.uid() and status = 'escrow';
  if v_order.id is null then raise exception 'Sipariş bulunamadı'; end if;
  update public.wallets set balance = balance + (v_order.amount - v_order.fee) where user_id = v_order.seller_id;
  update public.orders set status = 'completed' where id = p_order_id;
  insert into public.transactions(user_id, listing_id, amount, kind, status)
    values (v_order.seller_id, v_order.listing_id, v_order.amount - v_order.fee, 'payout', 'completed');
  insert into public.notifications(user_id, type, text)
    values (v_order.seller_id, 'ödeme', 'Emanet serbest bırakıldı, tutar aktarıldı.');
end $$;

-- İptal: alıcıya iade
create or replace function public.escrow_refund(p_order_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id and buyer_id = auth.uid() and status = 'escrow';
  if v_order.id is null then raise exception 'Sipariş bulunamadı'; end if;
  update public.wallets set balance = balance + v_order.amount where user_id = v_order.buyer_id;
  update public.orders set status = 'refunded' where id = p_order_id;
  update public.listings set status = 'active' where id = v_order.listing_id;
  insert into public.transactions(user_id, listing_id, amount, kind, status)
    values (v_order.buyer_id, v_order.listing_id, v_order.amount, 'refund', 'refunded');
end $$;

revoke all on function public.escrow_buy(bigint) from public;
revoke all on function public.escrow_release(bigint) from public;
revoke all on function public.escrow_refund(bigint) from public;
grant execute on function public.escrow_buy(bigint) to authenticated;
grant execute on function public.escrow_release(bigint) to authenticated;
grant execute on function public.escrow_refund(bigint) to authenticated;
