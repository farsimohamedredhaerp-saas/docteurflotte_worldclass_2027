import { LocaleContextMiddleware, getRequestLocale } from './locale-context.middleware';

describe('LocaleContextMiddleware', () => {
  let middleware: LocaleContextMiddleware;

  beforeEach(() => {
    middleware = new LocaleContextMiddleware();
  });

  it('résout la locale via l en-tête explicite x-df-locale', (done) => {
    const req: any = {
      headers: { 'x-df-locale': 'AR' },
    };
    const res: any = {};

    middleware.use(req, res, () => {
      expect(req.locale).toBe('ar');
      expect(getRequestLocale()).toBe('ar');
      done();
    });
  });

  it('résout la locale via la préférence utilisateur', (done) => {
    const req: any = {
      headers: {},
      user: { preferredLocale: 'en' },
    };
    const res: any = {};

    middleware.use(req, res, () => {
      expect(req.locale).toBe('en');
      expect(getRequestLocale()).toBe('en');
      done();
    });
  });

  it('résout la locale via Accept-Language si aucun en-tête explicite', (done) => {
    const req: any = {
      headers: { 'accept-language': 'ar-DZ,ar;q=0.9,fr;q=0.8' },
    };
    const res: any = {};

    middleware.use(req, res, () => {
      expect(req.locale).toBe('ar');
      expect(getRequestLocale()).toBe('ar');
      done();
    });
  });

  it('utilise le français comme locale par défaut (fail-safe)', (done) => {
    const req: any = {
      headers: {},
    };
    const res: any = {};

    middleware.use(req, res, () => {
      expect(req.locale).toBe('fr');
      expect(getRequestLocale()).toBe('fr');
      done();
    });
  });
});

