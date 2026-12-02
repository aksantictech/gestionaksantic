begin;

alter table public.profiles
  add column acces_deux boolean not null default false,
  add column archive_le timestamptz,
  add column telephone text,
  add constraint profiles_archive_inactif check (archive_le is null or not is_active);

create or replace function public.entreprise_autorisee()
returns text language sql stable security definer set search_path = '' as $$
  select public.entreprise_demandee()
  from public.profiles
  where id = auth.uid() and is_active
    and public.entreprise_demandee() in ('aksantic', 'imara')
    and (super_admin or acces_deux or entreprise = public.entreprise_demandee());
$$;

drop policy profils_lire on public.profiles;
create policy profils_lire on public.profiles for select to authenticated
  using (id = auth.uid() or (
    not super_admin and (select public.entreprise_autorisee()) is not null
    and (acces_deux or entreprise = (select public.entreprise_autorisee()))
  ));

create or replace function public.peut_acceder_document(chemin text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active
      and (super_admin or acces_deux or entreprise = public.entreprise_document(chemin))
      and (split_part(chemin, '/', 2) <> 'factures-def' or role in ('admin', 'finance'))
  );
$$;

-- Auth applique ses règles de changement d'adresse avant de confirmer l'e-mail.
-- Les métadonnées utilisateur ne contiennent ici que les champs d'identité.
create function public.synchroniser_identite_profil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
  set email = coalesce(new.email, email),
      full_name = case when new.raw_user_meta_data->'full_name' is distinct from old.raw_user_meta_data->'full_name'
        then coalesce(nullif(left(btrim(new.raw_user_meta_data->>'full_name'), 120), ''), full_name)
        else full_name end,
      poste = case when new.raw_user_meta_data->'poste' is distinct from old.raw_user_meta_data->'poste'
        then nullif(left(btrim(new.raw_user_meta_data->>'poste'), 120), '')
        else poste end,
      telephone = case when new.raw_user_meta_data->'telephone' is distinct from old.raw_user_meta_data->'telephone'
        then nullif(left(btrim(new.raw_user_meta_data->>'telephone'), 40), '')
        else telephone end
  where id = new.id;
  return new;
end $$;

create trigger synchroniser_identite_profil
after update of email, raw_user_meta_data on auth.users
for each row
when (old.email is distinct from new.email or old.raw_user_meta_data is distinct from new.raw_user_meta_data)
execute function public.synchroniser_identite_profil();

-- La suppression d'un compte laisse les opérations commerciales en place.
do $$
declare reference text[];
begin
  foreach reference slice 1 in array array[
    ['factures','created_by'], ['paiements','created_by'], ['depenses','created_by'],
    ['depenses','engage_par'], ['lettres','created_by'], ['budgets','created_by'],
    ['facture_historique','acteur_id']
  ]
  loop
    execute format('alter table public.%I drop constraint %I, add constraint %I foreign key (%I) references public.profiles(id) on delete set null',
      reference[1], reference[1] || '_' || reference[2] || '_fkey',
      reference[1] || '_' || reference[2] || '_fkey', reference[2]);
  end loop;
end $$;

commit;
