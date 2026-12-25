import { jstDay, jstDayStart } from "./time";

const DAY = 86_400_000;
export const INQUIRY_KEEP_DAYS = 365;
const WARN_DAYS = 14;

// 数え始めの日をまるごと残し、翌日から数えて days 日が過ぎた日の0時（日本時間）を返す
export const expiryFrom = (base: number, days: number) => jstDayStart(base) + (days + 1) * DAY;

export const expiryDate = (expiresAt: number) => jstDay(expiresAt).replaceAll("-", "/");

export const expiresSoon = (expiresAt: number, now = Date.now()) => expiresAt - now <= WARN_DAYS * DAY;
