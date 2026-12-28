"use client";

export function BrandLogoMark({ size = 44 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
      className="brand-logo-svg"
    >
      <rect
        x="3"
        y="3"
        width="38"
        height="38"
        rx="10"
        fill="#F8E0C8"
        stroke="#D68B0E"
        strokeWidth="2"
      />
      <path
        d="M11 32V12L22 24L33 12V32"
        stroke="#064E46"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SilkRibbonScene({ active = false, compact = false }) {
  return (
    <div
      className={`silk-scene ${compact ? "silk-scene-compact" : ""} ${
        active ? "silk-scene-active" : ""
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 605 260"
        fill="none"
        preserveAspectRatio="none"
        className="silk-ribbon-svg"
      >
        <defs>
          <linearGradient id="silkMain" x1="0" y1="120" x2="605" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C8935A" />
            <stop offset="28%" stopColor="#F9E5CD" />
            <stop offset="52%" stopColor="#E6B985" />
            <stop offset="78%" stopColor="#FDF1E4" />
            <stop offset="100%" stopColor="#D69E66" />
          </linearGradient>
          <linearGradient id="silkBack" x1="0" y1="80" x2="605" y2="180" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8F6134" />
            <stop offset="45%" stopColor="#DFB482" />
            <stop offset="100%" stopColor="#B8834E" />
          </linearGradient>
          <linearGradient id="threadGold" x1="0" y1="0" x2="1" y2="0" gradientUnits="objectBoundingBox">
            <stop offset="0%" stopColor="#A96C12" />
            <stop offset="42%" stopColor="#F8D58A" />
            <stop offset="72%" stopColor="#D68B0E" />
            <stop offset="100%" stopColor="#FFE7B8" />
          </linearGradient>
          <filter id="silkShadow" x="-10%" y="-20%" width="120%" height="150%">
            <feGaussianBlur stdDeviation="12" />
          </filter>
        </defs>

        {/* Soft drop shadow below the ribbon */}
        <path
          d="M-20 198 C 95 95, 195 105, 295 152 C 395 198, 495 182, 625 96 L 625 142 C 495 228, 395 232, 295 182 C 195 135, 95 132, -20 228 Z"
          fill="#001D19"
          opacity="0.48"
          filter="url(#silkShadow)"
        />

        {/* Back fold of the silk ribbon */}
        <path
          className="silk-fold-back"
          d="M-20 182 C 90 120, 175 185, 285 138 C 390 92, 480 188, 625 112 L 625 148 C 480 218, 390 128, 285 170 C 175 215, 90 155, -20 208 Z"
          fill="url(#silkBack)"
        />

        {/* Main sweeping champagne silk ribbon */}
        <path
          className="silk-fold-front"
          d="M-20 192 C 85 72, 190 78, 290 140 C 392 204, 490 192, 625 82 L 625 126 C 490 222, 392 224, 290 162 C 190 105, 85 112, -20 222 Z"
          fill="url(#silkMain)"
        />

        {/* Soft shadow under the thread for depth */}
        <path
          d="M-10 198 C 80 106, 178 96, 268 148 C 362 202, 458 184, 514 148"
          stroke="#4A2C08"
          strokeWidth="5.2"
          strokeLinecap="round"
          opacity="0.38"
          transform="translate(0 2)"
        />

        {/* Main champagne-gold thread, visually connected to the spool */}
        <path
          className="silk-gold-thread"
          d="M-10 198 C 80 106, 178 96, 268 148 C 362 202, 458 184, 514 148"
          stroke="url(#threadGold)"
          strokeWidth="3.6"
          strokeLinecap="round"
        />

        {/* Fine highlight gives the thread a silky, dimensional finish */}
        <path
          className="silk-thread-highlight"
          d="M-10 196 C 80 104, 178 94, 268 146 C 362 200, 458 182, 514 146"
          stroke="#FFE7B8"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.9"
        />

        {/* Tiny stitch marks along the thread */}
        <path
          className="silk-thread-stitches"
          d="M-10 198 C 80 106, 178 96, 268 148 C 362 202, 458 184, 514 148"
          stroke="#FFF0D1"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeDasharray="1 13"
          opacity="0.88"
        />
      </svg>

      {/* Realistic 3D Golden Thread Spool */}
      <div className="spool-3d">
        <span className="spool-flange spool-flange-top" />
        <span className="spool-core" />
        <span className="spool-flange spool-flange-bottom" />
      </div>
    </div>
  );
}

export function SecurityShieldArt({ active = false, revealed = false }) {
  return (
    <div
      className={`auth-illustration ${active ? "auth-illustration-active" : ""} ${
        revealed ? "auth-illustration-open" : ""
      }`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 140 150" fill="none" className="illustration-svg">
        <path
          className="shield-outline"
          d="M70 14 C 86 24, 104 28, 120 26 C 121 68, 104 108, 70 134 C 36 108, 19 68, 20 26 C 36 28, 54 24, 70 14 Z"
          stroke="#D68B0E"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="70" cy="64" r="9" fill="#F8E0C8" className="shield-keyhole-head" />
        <rect x="66" y="70" width="8" height="22" rx="3.5" fill="#F8E0C8" className="shield-keyhole-stem" />
      </svg>
    </div>
  );
}

export function EnvelopeArt() {
  return (
    <div className="auth-illustration auth-illustration-active" aria-hidden="true">
      <svg viewBox="0 0 140 120" fill="none" className="illustration-svg">
        <rect
          className="envelope-box"
          x="15"
          y="23"
          width="110"
          height="74"
          rx="8"
          stroke="#D68B0E"
          strokeWidth="2.8"
        />
        <path
          className="envelope-flap"
          d="M17 28 L70 68 L123 28"
          stroke="#F8E0C8"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function AnimatedEyeIcon({ visible = false }) {
  return (
    <svg width="22" height="18" viewBox="0 0 24 20" fill="none" aria-hidden="true">
      <ellipse cx="12" cy="10" rx="9.5" ry="6" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="10" r="2.6" fill="currentColor" />
      <path
        d="M3 18 L21 2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        className={`eye-slash ${visible ? "eye-slash-hidden" : ""}`}
      />
    </svg>
  );
}

export function AnimatedWaveLoader() {
  return (
    <svg width="48" height="18" viewBox="0 0 48 18" fill="none" aria-hidden="true" className="wave-loader-svg">
      <path
        className="wave-loader-path"
        d="M2 9 Q 8 2, 14 9 T 26 9 T 38 9 T 46 9"
        stroke="#F8E0C8"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AnimatedCheckIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        className="check-trim-path"
        d="M4 12.5 L9.5 18 L20 6.5"
        stroke="#F8E0C8"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
