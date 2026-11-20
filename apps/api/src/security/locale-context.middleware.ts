import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { AsyncLocalStorage } from 'async_hooks';

export type SupportedLocale = 'fr' | 'ar' | 'en';

export interface RequestLocaleStore {
  locale: SupportedLocale;
}

export const localeAsyncLocalStorage = new AsyncLocalStorage<RequestLocaleStore>();

export function getRequestLocale(): SupportedLocale {
  const store = localeAsyncLocalStorage.getStore();
  return store?.locale || 'fr';
}

@Injectable()
export class LocaleContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const rawHeader = req.headers['x-df-locale'];
    const explicitHeader = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

    let resolvedLocale: SupportedLocale = 'fr';

    if (explicitHeader && ['fr', 'ar', 'en'].includes(explicitHeader.toLowerCase())) {
      resolvedLocale = explicitHeader.toLowerCase() as SupportedLocale;
    } else if ((req as any).user?.preferredLocale && ['fr', 'ar', 'en'].includes((req as any).user.preferredLocale)) {
      resolvedLocale = (req as any).user.preferredLocale;
    } else if ((req as any).tenant?.defaultLocale && ['fr', 'ar', 'en'].includes((req as any).tenant.defaultLocale)) {
      resolvedLocale = (req as any).tenant.defaultLocale;
    } else {
      const rawAccept = req.headers['accept-language'];
      const acceptLang = (Array.isArray(rawAccept) ? rawAccept[0] : rawAccept)?.split(',')[0]?.substring(0, 2)?.toLowerCase();
      if (acceptLang === 'ar') resolvedLocale = 'ar';
      else if (acceptLang === 'en') resolvedLocale = 'en';
    }

    (req as any).locale = resolvedLocale;

    localeAsyncLocalStorage.run({ locale: resolvedLocale }, () => {
      next();
    });
  }
}

