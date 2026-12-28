create trigger converge_require_adult_registration before insert on auth.users
for each row execute function private.require_adult_registration();
