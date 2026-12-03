-- Keep the central-admin audit trail compatible with all active admin workflows.
-- The seller/product review RPCs update business state and audit records atomically.

alter table public.sarina_admin_audit_logs
  drop constraint if exists sarina_admin_audit_logs_action_check;

alter table public.sarina_admin_audit_logs
  add constraint sarina_admin_audit_logs_action_check
  check (action in (
    'user_roles_updated',
    'marketplace_seller_review',
    'marketplace_regulated_product_review'
  ));
