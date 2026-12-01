/** Where the prices come from. Always in view on the main screen (PRODUCT.md, Brand Commitments). */
export function SourceLine({ className = '' }: { className?: string }) {
  return (
    <p className={`source-line ${className}`}>
      Prix publiés par la Régie de l’énergie. Chaque station déclare les siens.
    </p>
  )
}
