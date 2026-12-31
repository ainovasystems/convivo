-- =============================================================================
-- Solo puntúan las reseñas de estancias con contrato firmado en Hommie (modelo
-- aprobado por el usuario, diciembre de 2026; cambia la decisión 14).
--
-- Las demás se siguen publicando y viendo, sin contar en las medias. Tampoco
-- cuentan las «registradas a posteriori».
--
-- Compatible con el código anterior: cambia qué cuentan dos funciones y añade una.
-- =============================================================================
create function private.review_counts(p_review public.reviews)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not p_review.registered_late
     and exists (select 1 from public.contracts c where c.stay_id = p_review.stay_id and c.status = 'signed');
$$;
revoke execute on function private.review_counts(public.reviews) from public, anon, authenticated;

-- Cuáles de estas reseñas publicadas puntúan (para etiquetarlas en la web).
create function public.reviews_that_count(p_review_ids uuid[])
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.id
    from public.reviews r
   where r.id = any(p_review_ids[1:200])
     and (r.published_at <= now() and not private.review_is_hidden(r.id) or r.author_id = (select auth.uid()))
     and private.review_counts(r);
$$;
revoke execute on function public.reviews_that_count(uuid[]) from public;
grant execute on function public.reviews_that_count(uuid[]) to anon, authenticated;

create or replace function public.profile_review_stats(p_user_id uuid)
returns table (
  relationship public.review_relationship,
  review_count bigint,
  avg_rating numeric,
  criteria_avg jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with pub as (
    select r.relationship, r.rating, r.criteria
      from public.reviews r
     where r.subject_user_id = any(public.profile_lineage(p_user_id))
       and r.deleted_at is null
       and r.published_at <= now()
       and not private.review_is_hidden(r.id)
       and private.review_counts(r)
  ),
  crit as (
    select pub.relationship, c.key, round(avg(c.value::numeric), 2) as avg_value
      from pub, jsonb_each_text(pub.criteria) c
     group by pub.relationship, c.key
  )
  select p.relationship,
         count(*),
         round(avg(p.rating), 2),
         coalesce(
           (select jsonb_object_agg(crit.key, crit.avg_value) from crit where crit.relationship = p.relationship),
           '{}'::jsonb
         )
    from pub p
   group by p.relationship;
$$;

create or replace function public.listing_review_stats(p_listing_id uuid)
returns table (review_count bigint, avg_rating numeric, criteria_avg jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  with pub as (
    select r.rating, r.criteria
      from public.reviews r
     where r.subject_listing_id = p_listing_id
       and r.deleted_at is null
       and r.published_at <= now()
       and not private.review_is_hidden(r.id)
       and private.review_counts(r)
  )
  select count(*),
         round(avg(pub.rating), 2),
         coalesce(
           (select jsonb_object_agg(x.key, x.avg_value)
              from (select c.key, round(avg(c.value::numeric), 2) as avg_value
                      from pub, jsonb_each_text(pub.criteria) c
                     group by c.key) x),
           '{}'::jsonb
         )
    from pub;
$$;
