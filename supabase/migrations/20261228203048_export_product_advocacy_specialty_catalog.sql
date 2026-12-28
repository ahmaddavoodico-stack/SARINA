begin;

insert into public.expertise_categories(category_code,display_name,parent_id,is_active)
values
 ('export_product_advocacy','حامی تخصصی محصول و آمادگی صادرات | Export Product Advocacy',null,true)
on conflict (category_code) do update set display_name=excluded.display_name,is_active=true;

insert into public.expertise_categories(category_code,display_name,parent_id,is_active)
select v.category_code,v.display_name,p.id,true
from (values
 ('export_quality_standards','کیفیت، استاندارد و گواهی محصول | Product Quality & Standards'),
 ('export_documents_compliance','مدارک و الزامات صادراتی محصول | Export Documentation & Compliance'),
 ('export_institutional_followup','پیگیری نهادی و سازمانی صادرات | Export Institutional Follow-up')
) as v(category_code,display_name)
join public.expertise_categories p on p.category_code='export_product_advocacy'
on conflict (category_code) do update
set display_name=excluded.display_name,parent_id=excluded.parent_id,is_active=true;

commit;