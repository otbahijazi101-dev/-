import { BrandMark } from '@/components/listener/icons';
import { StudioTabs, type StudioTab } from '@/components/studio-tabs';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createServerSupabaseClient } from '@/lib/supabase/server';

// Top bar of the studio: the way back to the listener app, the studio sections and sign-out.
export async function StudioNav({ siteName, logo }: { siteName: string; logo: boolean }) {
  let signedIn = false;
  let isAdmin = false;

  if (isSupabaseConfigured) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase.from('profiles').select('role, status').eq('id', user.id).maybeSingle();
        if (profile?.status === 'active') {
          signedIn = true;
          isAdmin = profile.role === 'admin';
        }
      }
    } catch {
      signedIn = false;
    }
  }

  const items: StudioTab[] = signedIn
    ? [
      { href: '/my-tracks', label: 'ملفاتي' },
      { href: '/upload', label: 'رفع' },
      ...(isAdmin ? [{ href: '/admin', label: 'الإدارة' }] : []),
      { href: '/account', label: 'حسابي' },
    ]
    : [];

  return (
    <header className="studio-bar">
      <div className="studio-bar-top">
        <a className="studio-brand" href="/"><BrandMark logo={logo} size={logo ? 32 : 22} />{siteName}</a>
        {signedIn ? (
          <form action="/api/auth/logout" method="post">
            <button className="button button-ghost button-small" type="submit">خروج</button>
          </form>
        ) : null}
      </div>
      {items.length ? <StudioTabs items={items} /> : null}
    </header>
  );
}
