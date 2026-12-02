begin;

alter table profiles add column entreprise text not null default 'aksantic'
  check (entreprise in ('aksantic', 'imara'));
alter table profiles add column super_admin boolean not null default false
  check (not super_admin or (is_active and role = 'admin'));
create unique index profiles_un_super_admin on profiles (super_admin) where super_admin;

-- Les privilèges proviennent uniquement des écritures serveur dans profiles.
drop policy p_self on profiles;
drop policy p_admin on profiles;
revoke insert, update, delete, truncate on profiles from anon, authenticated;
create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, is_active)
  values (new.id, new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), false);
  return new;
end $$;

create function entreprise_demandee()
returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('request.headers', true), '')::jsonb
    ->> 'x-entreprise', 'aksantic');
$$;

create function entreprise_autorisee()
returns text language sql stable security definer set search_path = '' as $$
  select public.entreprise_demandee()
  from public.profiles
  where id = auth.uid() and is_active
    and public.entreprise_demandee() in ('aksantic', 'imara')
    and (super_admin or entreprise = public.entreprise_demandee());
$$;

drop policy p_read on profiles;
create policy profils_lire on profiles for select to authenticated
  using (id = auth.uid() or entreprise = entreprise_autorisee() and not super_admin);

do $$
declare t text;
begin
  foreach t in array array['clients', 'factures', 'paiements', 'depenses', 'employes',
    'contrats', 'projets', 'parametres', 'lettres', 'budgets']
  loop
    execute format('alter table %I add column entreprise text not null default ''aksantic''
      check (entreprise in (''aksantic'', ''imara''))', t);
    execute format('alter table %I alter column entreprise set default entreprise_demandee()', t);
    execute format('create index on %I (entreprise)', t);
    execute format('create policy entreprise_isolation on %I as restrictive for all to authenticated
      using (entreprise = (select entreprise_autorisee()))
      with check (entreprise = (select entreprise_autorisee()))', t);
  end loop;
end $$;

alter table factures drop constraint factures_numero_key, add unique (entreprise, numero), add unique (entreprise, id);
alter table employes drop constraint employes_matricule_key, add unique (entreprise, matricule);
alter table contrats drop constraint contrats_reference_key, add unique (entreprise, reference);
alter table lettres drop constraint lettres_reference_key, add unique (entreprise, reference);
alter table budgets drop constraint budgets_annee_libelle_key, add unique (entreprise, annee, libelle);
alter table parametres drop constraint parametres_pkey, add primary key (entreprise, cle);
alter table clients add unique (entreprise, id);

-- Les clés étrangères bloquent les relations entre entreprises, y compris via API.
alter table factures drop constraint factures_client_id_fkey,
  add foreign key (entreprise, client_id) references clients (entreprise, id) on delete restrict;
alter table contrats drop constraint contrats_client_id_fkey,
  add foreign key (entreprise, client_id) references clients (entreprise, id) on delete restrict;
alter table projets drop constraint projets_client_id_fkey,
  add foreign key (entreprise, client_id) references clients (entreprise, id) on delete set null (client_id);
alter table lettres drop constraint lettres_client_id_fkey,
  add foreign key (entreprise, client_id) references clients (entreprise, id) on delete set null (client_id);
alter table paiements drop constraint paiements_facture_id_fkey,
  add foreign key (entreprise, facture_id) references factures (entreprise, id) on delete cascade;

create policy historique_entreprise on facture_historique as restrictive for select to authenticated
  using (exists (select 1 from factures where id = facture_id));

insert into parametres (entreprise, cle, valeur)
select 'imara', cle, valeur from parametres where entreprise = 'aksantic' and cle = 'taux_usd_cdf';

-- Les anciens chemins appartiennent à Aksantic. Les nouveaux sont préfixés.
create function entreprise_document(chemin text)
returns text language sql immutable set search_path = '' as $$
  select case when split_part(chemin, '/', 1) = 'imara' then 'imara' else 'aksantic' end;
$$;

-- Storage peut opérer indépendamment du contexte PostgREST.
create function peut_acceder_document(chemin text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active
      and (super_admin or entreprise = public.entreprise_document(chemin))
      and (split_part(chemin, '/', 2) <> 'factures-def' or role in ('admin', 'finance'))
  );
$$;

create policy documents_entreprise on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'documents' or public.peut_acceder_document(name))
  with check (bucket_id <> 'documents' or public.peut_acceder_document(name));

alter table contrats add check (pdf_path is null or entreprise_document(pdf_path) = entreprise);
alter table lettres add check (lettre_path is null or entreprise_document(lettre_path) = entreprise),
  add check (accuse_path is null or entreprise_document(accuse_path) = entreprise);
alter table depenses add check (justif_path is null or entreprise_document(justif_path) = entreprise);
alter table factures add column def_reference text, add column def_path text, add column def_nom text,
  add unique (entreprise, def_reference),
  add check (def_reference is null or length(btrim(def_reference)) > 0),
  add check (def_path is null or entreprise_document(def_path) = entreprise);

commit;
