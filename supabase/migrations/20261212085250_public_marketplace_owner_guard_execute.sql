-- The existing product SELECT policy evaluates this ownership predicate for
-- authenticated owners. For anonymous requests auth.uid() is NULL, so this
-- SECURITY DEFINER predicate can only return false and does not reveal ownership.
GRANT EXECUTE ON FUNCTION private.marketplace_seller_is_owner(uuid) TO anon;
