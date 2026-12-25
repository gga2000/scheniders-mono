/** A satin bow: two loops, two tails and a knot, in the shop's main colour. */
export function Bow({ className }: { className: string }) {
  const satin = "var(--bk-primary)";
  const shade = "color-mix(in srgb,var(--bk-ink) 45%,var(--bk-primary))";
  const shine = "color-mix(in srgb,var(--bk-on-primary) 28%,var(--bk-primary))";
  return (
    <svg className={className} viewBox="0 0 240 150" aria-hidden="true">
      <path d="M112 62C98 88 84 118 58 146L62 124L38 128C66 108 88 84 104 58Z" fill={satin} />
      <path d="M128 62C142 88 158 112 188 138L180 118L204 118C174 102 152 82 136 58Z" fill={satin} />
      <path d="M112 62C98 88 84 118 58 146L60 134C82 110 96 86 106 60Z" fill={shade} />
      <path d="M128 62C142 88 158 112 188 138L183 126C160 108 146 86 134 60Z" fill={shade} />
      <path d="M116 52C92 22 44 -4 16 12C-6 26 6 70 34 78C62 84 96 72 116 60Z" fill={satin} />
      <path d="M124 52C148 22 196 -4 224 12C246 26 234 70 206 78C178 84 144 72 124 60Z" fill={satin} />
      <path d="M112 55C88 40 58 30 38 36C22 42 26 60 42 62C64 64 92 60 112 57Z" fill={shade} />
      <path d="M128 55C152 40 182 30 202 36C218 42 214 60 198 62C176 64 148 60 128 57Z" fill={shade} />
      <path d="M106 44C84 24 50 8 26 16C52 14 82 28 106 48Z" fill={shine} />
      <path d="M134 44C156 24 190 8 214 16C188 14 158 28 134 48Z" fill={shine} />
      <path d="M106 42C112 37 128 37 134 42C138 50 138 62 134 70C128 75 112 75 106 70C102 62 102 50 106 42Z" fill={satin} />
      <path d="M112 42C109 52 109 60 112 71C115 60 115 52 112 42Z" fill={shine} />
      <path d="M126 41C130 52 130 60 126 72C124 60 124 52 126 41Z" fill={shade} />
    </svg>
  );
}
