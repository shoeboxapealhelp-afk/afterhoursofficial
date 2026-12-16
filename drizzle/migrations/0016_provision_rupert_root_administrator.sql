INSERT INTO public.user_roles (user_id, role)
VALUES ('7c35ebaa-b458-4839-8cc4-7da72e2a9929', 'admin')
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO public.root_administrators (user_id)
VALUES ('7c35ebaa-b458-4839-8cc4-7da72e2a9929')
ON CONFLICT (user_id) DO NOTHING;