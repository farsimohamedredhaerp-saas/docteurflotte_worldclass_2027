import type { frNavigation } from '../fr/navigation';

export const arNavigation = {
  brand: 'دكتور فلوت',
  tagline: 'الصيانة 5.0 والتتبع السيادي للأسطول',
  links: {
    cockpit: 'لوحة القيادة المباشرة',
    digitalTwin: 'التوأم الرقمي للمركبة',
    map: 'خريطة المحاور اللوجستية',
    dvir: 'فحص المركبة اليومي (DVIR)',
    workOrders: 'أوامر العمل (الورشة)',
    fuelScanner: 'مسح فواتير نفطال والوقود',
    coldChain: 'مراقبة سلسلة التبريد',
    dispatch: 'توجيه المسارات والمهام',
    settings: 'الإعدادات',
    admin: 'إدارة النظام',
    copilot: 'المساعد الذكي للورشة',
    guide: 'الدليل التقني المرجعي',
  },
  user: {
    profile: 'الملف الشخصي',
    logout: 'تسجيل الخروج',
    switchTenant: 'تبديل المؤسسة',
    roles: {
      director: 'مدير الأسطول',
      manager: 'مسؤول الحظيرة',
      technician: 'تقني الصيانة',
      driver: 'سائق',
    },
  },
  telemetryModes: {
    mode0: 'المستوى 0 — تصريحي / نفطال',
    mode1: 'المستوى 1 — تتبع قياسي GNSS',
    mode2: 'المستوى 2 — مباشر من المحرك CAN',
  },
} satisfies typeof frNavigation;

