/** Arabic and Persian digits as 0-9. */
function plainDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 0xf)).replace(/\D/g, "");
}

/**
 * A customer's phone half hidden, "0770 ••• 4412", as admin_mask_phone
 * (20261216050500) writes it. Only call it on the server: hiding in the
 * browser hides nothing.
 */
export function maskPhone(phone: string | null): string | null {
  if (!phone?.trim()) return null;
  const local = plainDigits(phone).replace(/^00/, "").replace(/^964/, "").replace(/^0/, "");
  if (local.length < 8) return "•••";
  return `0${local.slice(0, 3)} ••• ${local.slice(-4)}`;
}
