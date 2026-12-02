// Shimmer button in the style of 21st.dev's "shimmer-button": a light sweep runs
// across the button on a loop. Tailwind classes + one inline keyframe.
export function ShimmerButton({ className = '', children, disabled, ...props }) {
  return (
    <button
      disabled={disabled}
      className={`group relative inline-flex w-full items-center justify-center overflow-hidden rounded-xl px-5 py-3.5 text-[15px] font-extrabold text-white shadow-lg transition-transform active:scale-[0.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}
      {...props}
    >
      <style>{`@keyframes bs-shimmer{0%{transform:translateX(-120%) skewX(-20deg)}60%,100%{transform:translateX(220%) skewX(-20deg)}}
      @media (prefers-reduced-motion:reduce){.bs-shimmer{animation:none!important;display:none}}`}</style>
      <span
        aria-hidden="true"
        className="bs-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent"
        style={{ animation: disabled ? 'none' : 'bs-shimmer 2.6s ease-in-out infinite' }}
      />
      <span className="relative flex items-center gap-2">{children}</span>
    </button>
  );
}
