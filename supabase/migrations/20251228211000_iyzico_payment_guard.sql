-- Ödeme yazması yalnız sunucu oturumundaki bayrakla açılır. Diğer güncellemeler kilitli kalır.

create or replace function public.guard_booking_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_setting('drivepulse.payment_apply', true) = '1' then
    return new;
  end if;

  if public.is_admin() then
    if new.id is distinct from old.id
       or new.user_id is distinct from old.user_id
       or new.car_id is distinct from old.car_id
       or new.created_at is distinct from old.created_at then
      raise exception 'booking_fields_locked' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.car_id is distinct from old.car_id
     or new.starts_at is distinct from old.starts_at
     or new.ends_at is distinct from old.ends_at
     or new.total_amount is distinct from old.total_amount
     or new.pnr is distinct from old.pnr
     or new.created_at is distinct from old.created_at
     or new.extra_full_coverage is distinct from old.extra_full_coverage
     or new.extra_driver is distinct from old.extra_driver
     or new.extra_baby_seat is distinct from old.extra_baby_seat
     or new.extra_snow_chains is distinct from old.extra_snow_chains
     or new.extra_mini_damage is distinct from old.extra_mini_damage
     or new.coupon_code is distinct from old.coupon_code
     or new.discount_amount is distinct from old.discount_amount
     or new.fulfillment is distinct from old.fulfillment
     or new.delivery_address is distinct from old.delivery_address
     or new.delivery_fee is distinct from old.delivery_fee
     or new.payment_status is distinct from old.payment_status
     or new.iyzico_token is distinct from old.iyzico_token then
    raise exception 'booking_fields_locked' using errcode = '42501';
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if old.status = 'active' and new.status = 'completed' and old.ends_at <= now() then
    return new;
  end if;

  if old.status is distinct from 'active' or new.status is distinct from 'cancelled' then
    raise exception 'booking_status_locked' using errcode = '42501';
  end if;

  if old.starts_at <= now() then
    raise exception 'booking_already_started' using errcode = '42501';
  end if;

  return new;
end;
$$;

notify pgrst, 'reload schema';
