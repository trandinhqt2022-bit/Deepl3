import { Language } from './types';

export const DEEPL_LANGUAGES: Language[] = [
  { code: 'auto', name: 'Tự động phát hiện', nativeName: 'Auto-detect' },
  { code: 'BG', name: 'Bulgaria', nativeName: 'Български' },
  { code: 'CS', name: 'Séc', nativeName: 'Čeština' },
  { code: 'DA', name: 'Đan Mạch', nativeName: 'Dansk' },
  { code: 'DE', name: 'Đức', nativeName: 'Deutsch' },
  { code: 'EL', name: 'Hy Lạp', nativeName: 'Ελληνικά' },
  { code: 'EN', name: 'Anh', nativeName: 'English' },
  { code: 'ES', name: 'Tây Ban Nha', nativeName: 'Español' },
  { code: 'ET', name: 'Estonia', nativeName: 'Eesti' },
  { code: 'FI', name: 'Phần Lan', nativeName: 'Suomi' },
  { code: 'FR', name: 'Pháp', nativeName: 'Français' },
  { code: 'HU', name: 'Hungary', nativeName: 'Magyar' },
  { code: 'ID', name: 'Indonesia', nativeName: 'Bahasa Indonesia' },
  { code: 'IT', name: 'Ý', nativeName: 'Italiano' },
  { code: 'JA', name: 'Nhật', nativeName: '日本語' },
  { code: 'KO', name: 'Hàn', nativeName: '한국어' },
  { code: 'LT', name: 'Litva', nativeName: 'Lietuvių' },
  { code: 'LV', name: 'Latvia', nativeName: 'Latviešu' },
  { code: 'NB', name: 'Na Uy (Bokmål)', nativeName: 'Norsk Bokmål' },
  { code: 'NL', name: 'Hà Lan', nativeName: 'Nederlands' },
  { code: 'PL', name: 'Ba Lan', nativeName: 'Polski' },
  { code: 'PT', name: 'Bồ Đào Nha', nativeName: 'Português' },
  { code: 'RO', name: 'Rumani', nativeName: 'Română' },
  { code: 'RU', name: 'Nga', nativeName: 'Русский' },
  { code: 'SK', name: 'Slovakia', nativeName: 'Slovenčina' },
  { code: 'SL', name: 'Slovenia', nativeName: 'Slovenščina' },
  { code: 'SV', name: 'Thụy Điển', nativeName: 'Svenska' },
  { code: 'TR', name: 'Thổ Nhĩ Kỳ', nativeName: 'Türkçe' },
  { code: 'UK', name: 'Ukraina', nativeName: 'Українська' },
  { code: 'VI', name: 'Tiếng Việt', nativeName: 'Tiếng Việt' },
  { code: 'ZH', name: 'Trung (Giản thể)', nativeName: '中文 (简体)' },
];

export const TARGET_LANGUAGES = DEEPL_LANGUAGES.filter(l => l.code !== 'auto');

export const FORMALITY_OPTIONS = [
  { value: 'default', label: 'Mặc định' },
  { value: 'more', label: 'Trang trọng hơn' },
  { value: 'less', label: 'Thân mật hơn' },
  { value: 'prefer_more', label: 'Ưu tiên trang trọng' },
  { value: 'prefer_less', label: 'Ưu tiên thân mật' },
];

export const MAX_FILE_SIZE_MB = 10;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

export const SUPPORTED_FILE_TYPES = ['application/pdf'];
export const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46]; // %PDF

export const POLL_INTERVAL_MS = 2000;
export const MAX_POLL_TIME_MS = 5 * 60 * 1000; // 5 minutes
