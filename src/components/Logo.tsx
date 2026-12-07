import { usePublicSettings } from '../data/api';

export function Logo({ size = 34 }: { size?: number }) {
  const { data } = usePublicSettings();
  if (data?.logo_data_url) {
    return (
      <img
        src={data.logo_data_url}
        alt={data.short_name || 'BurbuClean'}
        style={{ height: size, width: 'auto', maxWidth: Math.round(size * 1.9), objectFit: 'contain', borderRadius: 6 }}
      />
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" role="img" aria-label="BurbuClean">
      <rect x="8" y="6" width="48" height="52" rx="11" fill="#1C92E8" stroke="#0B4FA8" strokeWidth="3.2" />
      <rect x="14" y="12" width="12" height="3.6" rx="1.8" fill="#0B4FA8" />
      <circle cx="47" cy="13.8" r="2.8" fill="#0B4FA8" />
      <circle cx="32" cy="36" r="14.5" fill="#FFFFFF" stroke="#0B4FA8" strokeWidth="3.2" />
      <path d="M21 38.5C24.5 41.5 28.5 41.5 32 38.5C35.5 35.5 39.5 35 43 37.5C41.8 43.2 37.4 47 32 47C26.4 47 22 43.4 21 38.5Z" fill="#1C92E8" />
      <path d="M21.5 34.5C25 36.5 29 35.5 32 33C35.2 30.5 39 31 42.2 33C41.5 30 39.8 27.8 38 27C36 30 32.8 31.4 29.5 33.2C26.2 34.8 23.2 34 21.5 34.5Z" fill="#7DD3FC" />
    </svg>
  );
}
