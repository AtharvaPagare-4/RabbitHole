interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = 'w-5 h-5' }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#15181E" />
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="12.5"
        stroke="currentColor"
        strokeOpacity="0.14"
        strokeWidth="2"
      />
      <path
        d="M32 32L18 19M32 32L47 21M32 32L44 47M32 32L17 44"
        stroke="#D99B26"
        strokeOpacity="0.78"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="18" cy="19" r="4.5" fill="#15181E" stroke="#D99B26" strokeWidth="2.5" />
      <circle cx="47" cy="21" r="4.5" fill="#15181E" stroke="#84B6E3" strokeWidth="2.5" />
      <circle cx="44" cy="47" r="4.5" fill="#15181E" stroke="#D99B26" strokeWidth="2.5" />
      <circle cx="17" cy="44" r="4" fill="#15181E" stroke="#4FA382" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="7" fill="#D99B26" />
      <circle cx="32" cy="32" r="2.75" fill="#0D0F12" />
    </svg>
  );
}
