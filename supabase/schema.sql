-- ============================================================
-- Aura: โครงสร้างปลอดภัยด้วย Supabase Auth + RLS
-- รันใน Supabase → SQL Editor ทีละส่วน (ยังไม่ได้ทดสอบกับฐานข้อมูลจริง)
--
-- !! อย่ารันบนโปรเจกต์ที่เว็บ/บอร์ดเวอร์ชันเก่าใช้อยู่ !!
-- ตารางใหม่ใช้ชื่อต่างจากเดิม (devices, user_rooms) ไม่แตะ aura_* เดิม
-- แต่เว็บและบอร์ดต้องแก้ให้เรียกตารางใหม่/ฟังก์ชัน board_* ก่อนถึงจะใช้ได้
-- ============================================================

-- ---------- 1) ตารางอุปกรณ์ ----------
create table if not exists public.devices (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid references auth.users(id) on delete set null,
  name             text not null default 'Aura',
  claim_code       text unique default substr(md5(random()::text || clock_timestamp()::text), 1, 12),
  secret_hash      text not null,                       -- sha256 ของรหัสลับบอร์ด
  fan_on           boolean not null default false,
  fan_trigger      boolean not null default false,
  learn_mode       text not null default 'none' check (learn_mode in ('none','on','off')),
  online           boolean not null default false,
  last_command     text,
  presence_detected boolean not null default false,
  absence_timer_min int not null default 10 check (absence_timer_min between 1 and 60),
  timer_enabled    boolean not null default false,
  neopixel_color   text not null default '#34D399' check (neopixel_color ~ '^#[0-9A-Fa-f]{6}$'),
  neopixel_brightness int not null default 80 check (neopixel_brightness between 0 and 100),
  captured_ir_on   text,
  captured_ir_off  text,
  sync_ir_trigger  boolean not null default false,
  updated_at       timestamptz not null default now()
);

alter table public.devices enable row level security;

-- เจ้าของเท่านั้นที่เห็น/แก้อุปกรณ์ของตัวเอง
drop policy if exists devices_owner_select on public.devices;
create policy devices_owner_select on public.devices
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists devices_owner_update on public.devices;
create policy devices_owner_update on public.devices
  for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- จำกัดระดับคอลัมน์ (ซ่อน secret_hash / claim_code และห้ามแก้ owner_id)
revoke all on public.devices from anon, authenticated;
grant select (id, owner_id, name, fan_on, fan_trigger, learn_mode, online, last_command,
              presence_detected, absence_timer_min, timer_enabled, neopixel_color,
              neopixel_brightness, captured_ir_on, captured_ir_off, sync_ir_trigger, updated_at)
  on public.devices to authenticated;
grant update (name, fan_on, fan_trigger, learn_mode, sync_ir_trigger, captured_ir_on,
              captured_ir_off, timer_enabled, absence_timer_min, neopixel_color, neopixel_brightness)
  on public.devices to authenticated;

-- ---------- 2) ห้องของผู้ใช้ ----------
create table if not exists public.user_rooms (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  room_key    text not null,
  room_name   text not null,
  device_name text not null default 'พัดลม / แอร์',
  ir_on_code  text not null default '',
  ir_off_code text not null default '',
  updated_at  timestamptz not null default now(),
  unique (user_id, room_key)
);

alter table public.user_rooms enable row level security;

drop policy if exists user_rooms_own on public.user_rooms;
create policy user_rooms_own on public.user_rooms
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.user_rooms from anon;
grant select, insert, update, delete on public.user_rooms to authenticated;

-- ---------- 3) ผู้ใช้กดผูกบอร์ดด้วยรหัสจับคู่ ----------
create or replace function public.claim_device(p_code text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  update public.devices
     set owner_id = auth.uid(), claim_code = null
   where claim_code = lower(trim(p_code)) and owner_id is null
   returning id into v;
  if v is null then raise exception 'invalid or used code'; end if;
  return v;
end $$;

revoke all on function public.claim_device(text) from public, anon;
grant execute on function public.claim_device(text) to authenticated;

-- ---------- 4) ฟังก์ชันสำหรับบอร์ด (ยืนยันตัวด้วยรหัสลับ ไม่ใช่ key เว็บ) ----------
create or replace function public._board_auth(p_device uuid, p_secret text)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (
    select 1 from public.devices
     where id = p_device
       and secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    raise exception 'unauthorized';
  end if;
end $$;
revoke all on function public._board_auth(uuid, text) from public, anon, authenticated;

-- บอร์ดอ่านคำสั่งที่รอ
create or replace function public.board_poll(p_device uuid, p_secret text)
returns table (fan_on boolean, fan_trigger boolean, learn_mode text, sync_ir_trigger boolean)
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._board_auth(p_device, p_secret);
  return query
    select d.fan_on, d.fan_trigger, d.learn_mode, d.sync_ir_trigger
      from public.devices d where d.id = p_device;
end $$;

-- บอร์ดอ่านรหัส IR ที่บันทึกไว้
create or replace function public.board_codes(p_device uuid, p_secret text)
returns table (captured_ir_on text, captured_ir_off text)
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._board_auth(p_device, p_secret);
  return query
    select d.captured_ir_on, d.captured_ir_off
      from public.devices d where d.id = p_device;
end $$;

-- บอร์ดรายงานสถานะ (อัปเดตเฉพาะคอลัมน์ที่อนุญาต, updated_at = เวลาเซิร์ฟเวอร์)
create or replace function public.board_update(p_device uuid, p_secret text, p_patch jsonb)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._board_auth(p_device, p_secret);
  update public.devices set
    online            = coalesce((p_patch->>'online')::boolean, online),
    last_command      = coalesce(p_patch->>'last_command', last_command),
    fan_trigger       = coalesce((p_patch->>'fan_trigger')::boolean, fan_trigger),
    learn_mode        = coalesce(p_patch->>'learn_mode', learn_mode),
    sync_ir_trigger   = coalesce((p_patch->>'sync_ir_trigger')::boolean, sync_ir_trigger),
    presence_detected = coalesce((p_patch->>'presence_detected')::boolean, presence_detected),
    captured_ir_on    = coalesce(p_patch->>'captured_ir_on', captured_ir_on),
    captured_ir_off   = coalesce(p_patch->>'captured_ir_off', captured_ir_off),
    updated_at        = now()
  where id = p_device;
end $$;

revoke all on function public.board_poll(uuid, text)            from public;
revoke all on function public.board_codes(uuid, text)           from public;
revoke all on function public.board_update(uuid, text, jsonb)   from public;
grant execute on function public.board_poll(uuid, text)          to anon;
grant execute on function public.board_codes(uuid, text)         to anon;
grant execute on function public.board_update(uuid, text, jsonb) to anon;

-- ---------- 5) สร้างบอร์ดเครื่องแรก (รันเองใน SQL Editor เท่านั้น) ----------
-- เปลี่ยน 'รหัสลับยาวๆ-สุ่ม-อย่างน้อย-32-ตัว' แล้วเก็บไว้ใส่ในเฟิร์มแวร์
-- ผลลัพธ์: id = DEVICE_ID ในเฟิร์มแวร์, claim_code = รหัสให้ผู้ใช้ผูกบอร์ดในเว็บ
--
-- insert into public.devices (secret_hash)
-- values (encode(extensions.digest('รหัสลับยาวๆ-สุ่ม-อย่างน้อย-32-ตัว', 'sha256'), 'hex'))
-- returning id, claim_code;

-- ---------- 6) (ไม่บังคับ) ลบตารางเก่า หลังย้ายเว็บ/บอร์ดเสร็จแล้วเท่านั้น ----------
-- drop table if exists public.aura_users;
-- drop table if exists public.aura_user_rooms;
-- drop table if exists public.aura_device;

-- ============================================================
-- เพิ่มเติม v1.9.1: ผูกบอร์ดอัตโนมัติด้วยอีเมลเจ้าของ (ไม่ต้องกรอกรหัสจับคู่)
-- ============================================================
alter table public.devices add column if not exists owner_email text;

create or replace function public.claim_my_device()
returns uuid
language plpgsql security definer set search_path = public, auth as $$
declare v uuid; u_email text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;

  select id into v from public.devices where owner_id = auth.uid() limit 1;
  if v is not null then return v; end if;

  -- ต้องเป็นอีเมลที่ยืนยันแล้วเท่านั้น (สมัครอีเมลต้องกดลิงก์ / Google ยืนยันให้แล้ว)
  select lower(email) into u_email from auth.users
   where id = auth.uid() and email_confirmed_at is not null;
  if u_email is null then return null; end if;

  update public.devices
     set owner_id = auth.uid(), claim_code = null
   where owner_id is null and lower(owner_email) = u_email
   returning id into v;
  return v;  -- null ถ้าไม่มีบอร์ดที่ตั้งอีเมลนี้ไว้
end $$;

revoke all on function public.claim_my_device() from public, anon;
grant execute on function public.claim_my_device() to authenticated;

-- ตั้งอีเมลเจ้าของให้บอร์ด (รันเองครั้งเดียว เปลี่ยนเป็นอีเมลของคุณ):
-- update public.devices set owner_email = 'you@example.com';
