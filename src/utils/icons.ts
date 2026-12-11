const icon = (id: string, fallback: string) =>
  `<tg-emoji emoji-id="${id}">${fallback}</tg-emoji>`;

export const icons = {
  shop: icon("5920332557466997677", "🏪"),
  catalog: icon("5766994197705921104", "🗂"),
  box: icon("5778672437122045013", "📦"),
  price: icon("5890727932011223292", "🏷"),
  orders: icon("6050643982646513651", "📄"),
  phone: icon("6039605143601680423", "📞"),
  address: icon("6042011682497106307", "📍"),
  ok: icon("5774022692642492953", "✅"),
  cancel: icon("5774077015388852135", "❌"),
  trash: icon("6039522349517115015", "🗑"),
  back: icon("5960671702059848143", "⬅️"),
  warn: icon("6030563507299160824", "❗️"),
  admin: icon("6030445631921721471", "🛡"),
  add: icon("5882207227997066107", "➕"),
  file: icon("6037475557082403885", "📁"),
  adult: icon("5922610170034132416", "🔞"),
};
export const tableSpacer = (cols = 1) =>
  `<tr><td${cols > 1 ? ` colspan="${cols}"` : ""} align="center">${"─".repeat(25)}</td></tr>`;
