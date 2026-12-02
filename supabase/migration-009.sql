begin;

create function public.peut_gerer_marques(chemin text)
returns boolean language sql stable security definer set search_path = '' as $$
  select chemin ~ '^(aksantic|imara)/signatures/(signature|cachet)$'
    and exists (
      select 1 from public.profiles
      where id = auth.uid() and is_active and super_admin
    );
$$;

create or replace function public.peut_acceder_document(chemin text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active
      and (super_admin or acces_deux or entreprise = public.entreprise_document(chemin))
      and (split_part(chemin, '/', 2) not in ('factures-def', 'signatures') or role in ('admin', 'finance'))
  );
$$;

create policy marques_deposer on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'documents' or split_part(name, '/', 2) <> 'signatures' or public.peut_gerer_marques(name));

create policy marques_modifier on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'documents' or split_part(name, '/', 2) <> 'signatures' or public.peut_gerer_marques(name))
  with check (bucket_id <> 'documents' or split_part(name, '/', 2) <> 'signatures' or public.peut_gerer_marques(name));

create policy marques_retirer on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'documents' or split_part(name, '/', 2) <> 'signatures' or public.peut_gerer_marques(name));

commit;
