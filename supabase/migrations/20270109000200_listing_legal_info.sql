-- Datos que la ley obliga a incluir en un anuncio de alquiler (auditoría legal, borrador para el abogado):
-- calificación energética (RD 390/2021, art. 17.3) y, cuando proceda, índice de referencia, límite de
-- renta, condición de gran tenedor y número de registro (RDL 29/2026, art. 20). Solo añade columnas:
-- el código anterior sigue funcionando. La app exige los obligatorios al publicar y al guardar.

alter table public.listings
  add column energy_consumption text
    constraint listings_energy_consumption_valid check (energy_consumption in ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'exempt')),
  add column energy_emissions text
    constraint listings_energy_emissions_valid check (energy_emissions in ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'exempt')),
  add column reference_index text constraint listings_reference_index_len check (char_length(reference_index) <= 200),
  add column rent_limit integer constraint listings_rent_limit_valid check (rent_limit between 1 and 20000),
  add column large_holder boolean not null default false,
  add column registry_code text constraint listings_registry_code_len check (char_length(registry_code) <= 60);

comment on column public.listings.large_holder is 'Declarado por quien publica: gran tenedor (Ley 12/2023, art. 3.k). No se verifica.';
