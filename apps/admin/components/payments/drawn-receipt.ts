/** A receipt drawn for the Previews page, so no real person's transfer is shown. */
export function drawnReceipt(app: "Qi" | "Zain Cash", amount: string, no: string, day: string, oddAmount = false): string {
  const line = (y: number, label: string, value: string) =>
    `<text x="20" y="${y}" font-size="12" fill="#6b7280">${label}</text><text x="20" y="${y + 18}" font-size="15" font-weight="600" fill="#111827">${value}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="288" height="384" font-family="sans-serif"><rect width="288" height="384" fill="#fff"/><rect width="288" height="66" fill="${app === "Qi" ? "#f5c518" : "#3b1d5e"}"/><text x="20" y="42" font-size="22" font-weight="700" fill="${app === "Qi" ? "#111827" : "#fff"}">${app}</text><text x="20" y="112" ${
    oddAmount ? 'font-family="serif" font-size="31" fill="#374151"' : 'font-size="28" font-weight="700" fill="#111827"'
  }>${amount} IQD</text>${line(152, "Transfer no.", no)}${line(204, "Date", day)}${app === "Qi" ? line(256, "To card", "6330 **** **** 9012") : line(256, "To wallet", "0780 *** 4417")}${line(308, "Status", "Completed")}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
