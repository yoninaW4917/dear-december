-- Makes one account the owner of the tree. Run it in the Supabase SQL Editor
-- AFTER creating your user under Authentication → Users.
--
-- Change the email on the next line to yours, then press Run.
do $$
declare
  owner_email text := 'YOUR-EMAIL-HERE';
  owner_id uuid;
begin
  select id into owner_id from auth.users where lower(email) = lower(btrim(owner_email));
  if owner_id is null then
    raise exception 'There is no account for "%" yet. Create it under Authentication → Users first, and check the spelling.', owner_email;
  end if;
  insert into public.owners (user_id) values (owner_id) on conflict do nothing;
end
$$;

-- What you should see: your email.
select u.email as tree_owner from public.owners o join auth.users u on u.id = o.user_id;
