begin;

alter table public.factures
  drop constraint factures_devise_check,
  add constraint factures_devise_check check (devise in ('CDF', 'EUR', 'USD')),
  alter column devise set default 'CDF';

alter table public.proformas
  drop constraint proformas_devise_check,
  add constraint proformas_devise_check check (devise in ('CDF', 'EUR', 'USD')),
  alter column devise set default 'CDF',
  alter column taux set default 1;

alter table public.paiements
  drop constraint paiements_devise_check,
  add constraint paiements_devise_check check (devise in ('CDF', 'EUR', 'USD'));

commit;
