-- Members can no longer write to their own profile row directly.
--
-- 0004 gave signed-in members an UPDATE rule on public.profiles for their own
-- row ("members update own profile"). The rule had no column limit, and 0005
-- later added the `role` column to the same table, so a member could have
-- changed their own role (member -> admin) with one API call. Nothing in the
-- app uses that rule: every profile change (name, mobile, email, avatar, role)
-- is made by a Server Action through the service-role client after it has
-- checked who is asking.
--
-- Applied on the live database on 2026-12-31. Safe to run again.

drop policy if exists "members update own profile" on public.profiles;
revoke update on public.profiles from anon, authenticated;

-- Members keep reading their own row ("members read own profile", 0004).
