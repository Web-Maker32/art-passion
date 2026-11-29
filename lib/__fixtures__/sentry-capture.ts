/** Shared by the Sentry privacy tests. All values are made up. */
export const TOKEN = "deadbeef".repeat(8);
export const ORDER_NUMBER = "AP-2026-0007";
export const COOKIE = `ap_order_${ORDER_NUMBER}=${ORDER_NUMBER}.${TOKEN}.${"c0ffee00".repeat(8)}`;
export const ORDER_PATH = `/order/${ORDER_NUMBER}?token=${TOKEN}`;
export const ORDER_URL = `https://shop.test${ORDER_PATH}`;

export const PRIVATE_VALUES = [
  TOKEN,
  "c0ffee00",
  ORDER_NUMBER,
  "ap_order_",
  "token=",
  "Ayesha",
  "923001234567",
  "ayesha@example.test",
  "House 12",
  "203.0.113.9",
  "PrivateAgent",
];

export const PRIVATE_TEXT = `Ayesha Khan +923001234567 ayesha@example.test House 12 ${COOKIE} ${ORDER_URL}`;
