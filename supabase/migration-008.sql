begin;

create table public.proformas (
  id uuid primary key default gen_random_uuid(),
  entreprise text not null default public.entreprise_demandee() check (entreprise in ('aksantic', 'imara')),
  numero text not null check (length(btrim(numero)) between 1 and 80),
  client_id uuid not null,
  objet text,
  date date not null default current_date,
  echeance date not null check (echeance >= date),
  devise text not null check (devise in ('USD', 'CDF')),
  taux numeric(14,4) not null check (taux > 0),
  lignes jsonb not null check (jsonb_typeof(lignes) = 'array' and jsonb_array_length(lignes) > 0),
  created_at timestamptz not null default now(),
  unique (entreprise, numero),
  foreign key (entreprise, client_id) references public.clients(entreprise, id) on delete restrict,
  check (devise <> 'CDF' or taux = 1)
);

alter table public.proformas enable row level security;
create policy proformas_entreprise on public.proformas for all to authenticated
  using (entreprise = (select public.entreprise_autorisee()) and (select public.can_see_money()))
  with check (entreprise = (select public.entreprise_autorisee()) and (select public.can_see_money()));

commit;
