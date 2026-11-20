import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import './tokens.css';
import './globals.css';
import { ThemeProvider } from '../context/ThemeContext';
import { DemoModeProvider } from '../context/DemoModeContext';
import { SystemConfigProvider } from '../context/SystemConfigContext';
import { DemoModeBanner } from '../components/navigation/DemoModeBanner';
import { I18nProvider } from '@/lib/i18n';
import { VALID_LOCALES, DEFAULT_LOCALE, type Locale } from '../locales/constants';

export const metadata: Metadata = {
  title: 'DocteurFlotte — Plateforme Décisionnelle & Maintenance des Actifs',
  description:
    'Plateforme SaaS décisionnelle, contrôle de gestion et maintenance proactive/préventive/prédictive des actifs opérationnels multi-métier.',
  icons: {
    icon: '/favicon.ico',
  },
};

export const viewport: Viewport = {
  themeColor: '#080b11',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get('df_locale')?.value as Locale | undefined;

  let initialLocale: Locale = DEFAULT_LOCALE;
  if (cookieLocale && (VALID_LOCALES as readonly string[]).includes(cookieLocale)) {
    initialLocale = cookieLocale;
  } else {
    try {
      const headerStore = await headers();
      const acceptLang = headerStore.get('accept-language')?.split(',')[0]?.substring(0, 2);
      if (acceptLang === 'ar') initialLocale = 'ar';
      else if (acceptLang === 'en') initialLocale = 'en';
    } catch {
      // Ignore
    }
  }

  const isRtl = initialLocale === 'ar';
  const fontClass = isRtl ? 'font-arabic' : 'font-sans';

  return (
    <html lang={initialLocale} dir={isRtl ? 'rtl' : 'ltr'} className={fontClass} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&family=Readex+Pro:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var savedTheme = localStorage.getItem('df_theme');
                var activeTheme = savedTheme === 'light' ? 'light' : 'dark';
                document.documentElement.classList.add(activeTheme);
                document.documentElement.setAttribute('data-theme', activeTheme);
              } catch (e) {}

              try {
                var savedLocale = localStorage.getItem('df_locale');
                if (savedLocale && (savedLocale === 'ar' || savedLocale === 'fr' || savedLocale === 'en')) {
                  var isR = savedLocale === 'ar';
                  document.documentElement.setAttribute('lang', savedLocale);
                  document.documentElement.setAttribute('dir', isR ? 'rtl' : 'ltr');
                  if (isR) {
                    document.documentElement.classList.add('font-arabic');
                    document.documentElement.classList.remove('font-sans');
                  } else {
                    document.documentElement.classList.add('font-sans');
                    document.documentElement.classList.remove('font-arabic');
                  }
                }
              } catch (e) {}

              if ('serviceWorker' in navigator) {
                if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
                  navigator.serviceWorker.getRegistrations().then(function(regs) {
                    for (var r of regs) { r.unregister(); }
                  });
                } else if (window.location.protocol.startsWith('http')) {
                  window.addEventListener('load', function() {
                    navigator.serviceWorker.register('/sw.js').catch(function() {});
                  });
                }
              }
            `,
          }}
        />
      </head>
      <body className="font-sans antialiased bg-[var(--df-bg-base)] text-[var(--df-text-main)] min-h-screen transition-colors duration-150" suppressHydrationWarning>
        <I18nProvider initialLocale={initialLocale}>
          <ThemeProvider>
            <DemoModeProvider>
              <SystemConfigProvider>
                <DemoModeBanner />
                {children}
              </SystemConfigProvider>
            </DemoModeProvider>
          </ThemeProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
