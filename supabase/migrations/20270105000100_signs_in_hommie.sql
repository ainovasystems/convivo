-- «Firma en Hommie»: quien anuncia dice que el contrato se firmará en Hommie.
-- Se ve en el anuncio y se puede filtrar (modelo aprobado, medidas contra saltarse el cobro).
alter table public.listings
  add column signs_in_hommie boolean not null default false,
  add constraint listings_signs_not_seeking check (kind <> 'seeking' or not signs_in_hommie);
