create index if not exists offers_status_idx
on public.offers(status);

create index if not exists offers_expiry_idx
on public.offers(expiry_date);

create index if not exists offers_shop_id_idx
on public.offers(shop_id);

create index if not exists offers_created_at_idx
on public.offers(created_at desc);

create index if not exists offers_offer_type_idx
on public.offers(offer_type);

create index if not exists saved_offers_user_idx
on public.saved_offers(user_id);

create index if not exists reviews_shop_idx
on public.reviews(shop_id);

create index if not exists notifications_user_idx
on public.notifications(recipient_id);

create index if not exists lottery_entries_user_idx
on public.lottery_entries(user_id);

create index if not exists offer_claims_shop_idx
on public.offer_claims(shop_id);

create index if not exists offer_claims_user_offer_idx
on public.offer_claims(user_id, offer_id);
