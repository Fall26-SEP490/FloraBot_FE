export function shopPackageName(value: string | null | undefined) {
  const name = value?.trim();
  if (!name) return 'Chưa có gói';
  const offer = /^Kiosk offer (.+) [0-9a-f-]{36}$/i.exec(name);
  if (offer) return `Thuê kiosk ${offer[1]}`;
  return /^Kiosk pricing [0-9a-f-]{36}$/i.test(name) ? 'Giá thuê theo kiosk' : name;
}
