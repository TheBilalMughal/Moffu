alter table public.reviews
  add column if not exists review_media_items jsonb not null default '[]'::jsonb;

alter table public.reviews
  add constraint reviews_review_media_items_is_array
  check (jsonb_typeof(review_media_items) = 'array');
