-- Public gallery captions and category labels are intentionally public metadata.
-- Keep private owner-only columns excluded while allowing the gallery clients to render captions.
grant select (id, farm_id, image_path, caption, category_code, created_at)
  on public.farm_gallery_posts to anon, authenticated;
