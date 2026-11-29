-- =============================================================================
-- Rejecting a diagnosis through a function (decision 208, replaces the direct update of
-- decisions 175 and 179).
--
-- The guard counted new characters in the notes, and the app writes "Motivo de rechazo: "
-- before the reason, so a reason of 2 characters passed. Now the reason itself is checked:
--
--   reject_diagnosis(p_diagnosis_id, p_reason)  security definer, one transaction
--     * diagnoses.approve                       not_authorized (42501)
--     * the diagnosis exists and is open        diagnosis_not_open
--     * the reason has 5 characters or more     reject_reason_required (after trimming)
--     * notes += "Motivo de rechazo: <reason>"; status = rejected
--
-- diagnoses_guard: a direct change to rejected through the API answers use_function
-- (reject_diagnosis), like approved and closed. A rejected, approved or closed diagnosis is
-- still never reopened nor edited.
--
-- First migration after 20261128900000: versions start at 20261129000000 (decision 196).
-- Safe to run more than once.
-- =============================================================================

create or replace function public.diagnoses_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Not an API request (migration, dashboard, or a definer function).
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'open' then
      raise exception 'use_function' using errcode = 'P0001', detail = 'diagnoses.status';
    end if;
    return new;
  end if;

  if old.status <> 'open' then
    raise exception 'diagnosis_not_editable' using errcode = 'P0001';
  end if;
  if new.status = old.status then
    return new;
  end if;
  raise exception 'use_function' using errcode = 'P0001',
    detail = case new.status
      when 'approved' then 'approve_diagnosis'
      when 'rejected' then 'reject_diagnosis'
      else 'close_work_order'
    end;
end;
$$;
revoke all on function public.diagnoses_guard() from public, anon, authenticated;

create or replace function public.reject_diagnosis(p_diagnosis_id uuid, p_reason text)
returns public.diagnoses
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.diagnoses;
  reason text := btrim(coalesce(p_reason, ''));
begin
  perform public.assert_capability('diagnoses.approve');
  select * into d from public.diagnoses where id = p_diagnosis_id for update;
  if not found or d.status <> 'open' then
    raise exception 'diagnosis_not_open' using errcode = 'P0001';
  end if;
  if char_length(reason) < 5 then
    raise exception 'reject_reason_required' using errcode = 'P0001';
  end if;
  update public.diagnoses
  set status = 'rejected',
      notes = concat_ws(E'\n', nullif(btrim(d.notes), ''), 'Motivo de rechazo: ' || reason)
  where id = d.id
  returning * into d;
  return d;
end;
$$;
revoke all on function public.reject_diagnosis(uuid, text) from public, anon;
grant execute on function public.reject_diagnosis(uuid, text) to authenticated;
