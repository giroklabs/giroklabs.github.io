// 서버 주소: 맥 시험 서버(node server/local.mjs)면 같은 곳, 아니면 배포한 Worker(2026-12-10).
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
export const API_BASE = local ? location.origin : "https://baeknyeon.claim-ticket-worker.workers.dev";
export const APP_STORE_URL = "https://apps.apple.com/kr/search?term=%ED%94%84%EB%A6%AC%EC%9B%A8%EB%94%A9"; // 앱 ID 나오면 바꿈
export const PLAY_URL = "https://play.google.com/store/apps/details?id=com.greego.baeknyeon";
