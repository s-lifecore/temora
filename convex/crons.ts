import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// 日本時間の 0:10 ごろ。期限は日本時間の0時なので、表示した日のうちに消える
crons.daily("delete expired rooms and inquiries", { hourUTC: 15, minuteUTC: 10 }, internal.cleanup.daily);

export default crons;
