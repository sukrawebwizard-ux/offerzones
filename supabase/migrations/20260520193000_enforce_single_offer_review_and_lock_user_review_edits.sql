with ranked_reviews as (
  select
    id,
    row_number() over (
      partition by user_id, offer_id
      order by created_at asc, id asc
    ) as review_rank
  from public.reviews
  where user_id is not null and offer_id is not null
)
delete from public.reviews r
using ranked_reviews rr
where r.id = rr.id
  and rr.review_rank > 1;

create unique index if not exists reviews_user_offer_unique_idx
on public.reviews(user_id, offer_id)
where user_id is not null and offer_id is not null;

drop policy if exists "Users can manage own reviews" on public.reviews;
drop policy if exists "Users can delete own reviews" on public.reviews;
