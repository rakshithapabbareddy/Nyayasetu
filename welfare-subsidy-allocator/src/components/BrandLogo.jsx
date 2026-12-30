export function BrandLogo({ className = 'h-12 w-auto', rounded = 'rounded-lg' }) {
  return (
    <img
      src="/nyayasetu-logo.jpg"
      alt="NyayaSetu — Bridging the Gap Between Welfare and Those Who Deserve It"
      className={`object-contain shrink-0 bg-white ${rounded} ${className}`}
    />
  )
}
