// 免登入開關（比賽期間用）。The only switch for the site's locks, read by the web page and the API.
//
//   true  = 不用登入就能使用，防截圖功能關閉。
//   false = 恢復 Google 登入、管理員核准、防截圖與浮水印。
//
// The locks themselves are all still in the code; set this back to false to restore them.
export const OPEN_ACCESS: boolean = true;
