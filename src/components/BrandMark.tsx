export function BrandMark({ className = 'w-8 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Left bracket — Red & Blue */}
      <path
        d="M17.5 4.5L7.5 14"
        stroke="#EA4335"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M7.5 14L17.5 23.5"
        stroke="#4285F4"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      {/* Right bracket — Green & Yellow */}
      <path
        d="M30.5 4.5L40.5 14"
        stroke="#34A853"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M40.5 14L30.5 23.5"
        stroke="#FBBC05"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
