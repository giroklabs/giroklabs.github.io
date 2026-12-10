// 프리웨딩 공통 규칙 (기준 구현). iOS(Sources/Core.swift)·안드로이드(Core.kt)가 같은 규칙을 따른다.
// 바꾸면 docs/PROTOCOL.md와 shared/test-vector.json, 세 곳 시험을 같이 고친다.
// 브라우저와 Node 24(globalThis.crypto) 모두에서 돈다.

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = globalThis.crypto.subtle;

export const PBKDF2_ITER = 200000;

// ---------- base64url ----------
export function b64u(bytes) {
  let s = "";
  const a = new Uint8Array(bytes);
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64u(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function hex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function randomB64u(n = 16) {
  return b64u(globalThis.crypto.getRandomValues(new Uint8Array(n)));
}
export async function sha256Hex(text) {
  return hex(await subtle.digest("SHA-256", enc.encode(text)));
}

// ---------- 열쇠 ----------
// 링크 #roomId.secret + 짝 PIN 6자리 → PBKDF2-SHA256 64바이트 → 앞 32 = AES 열쇠, 뒤 32 = 읽기·짝 쓰기 권한 재료
// 주인 칸 쓰기 증표(ownerToken)는 링크·PIN과 무관한 무작위 값이라 짝은 주인 칸을 고칠 수 없다(newOwnerToken).
export function parseLink(hash) {
  const h = (hash || "").replace(/^#/, "");
  const m = h.match(/^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{22})$/);
  return m ? { roomId: m[1], secret: m[2] } : null;
}
export function validPin(pin) {
  return /^[0-9]{6}$/.test(pin);
}
export async function deriveKeys(roomId, secret, pin) {
  const base = await subtle.importKey("raw", enc.encode(`${secret}:${pin}`), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(`baeknyeon:v1:${roomId}`), iterations: PBKDF2_ITER }, base, 512));
  const aesKey = await subtle.importKey("raw", bits.slice(0, 32), "AES-GCM", false, ["encrypt", "decrypt"]);
  const auth = bits.slice(32, 64);
  const token = async (slot) => {
    const buf = new Uint8Array(auth.length + slot.length);
    buf.set(auth, 0); buf.set(enc.encode(slot), auth.length);
    return hex(await subtle.digest("SHA-256", buf));
  };
  return { aesKey, partnerToken: await token("partner"), readToken: await token("read") };
}
export function newOwnerToken() {
  return hex(globalThis.crypto.getRandomValues(new Uint8Array(32)));
}

export async function seal(aesKey, roomId, slot, obj) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(`${roomId}:${slot}`) }, aesKey, enc.encode(JSON.stringify(obj)));
  return { iv: b64u(iv), ct: b64u(ct) };
}
export async function open(aesKey, roomId, slot, box) {
  const pt = await subtle.decrypt({ name: "AES-GCM", iv: unb64u(box.iv), additionalData: enc.encode(`${roomId}:${slot}`) }, aesKey, unb64u(box.ct));
  return JSON.parse(dec.decode(pt));
}

// ---------- 문서 ----------
export function won(n) {
  const v = Math.max(0, Math.round(Number(n) || 0));
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** 조항 고른 것의 서명: 짝의 "좋아요"가 지금 고른 내용에 대한 것인지 확인용 */
export function pickSig(pick) {
  if (!pick) return "";
  const inputs = pick.inputs || {};
  const keys = Object.keys(inputs).sort();
  return `${pick.opt}|${keys.map((k) => `${k}=${inputs[k]}`).join(",")}`;
}

export function fillText(option, inputs = {}) {
  return option.text.replace(/\{(\w+)\}/g, (_, k) => {
    const def = (option.inputs || []).find((i) => i.key === k);
    const v = inputs[k] ?? def?.default;
    if (def?.type === "amount") return won(v);
    return String(v);
  });
}

/** 고정 조항의 문구: follows가 있으면 그 조항에서 고른 보기와 같은 id, 없으면 첫 보기 */
export function fixedOption(c, picks) {
  const f = c.follows ? picks?.[c.follows]?.opt : null;
  return c.options.find((x) => x.id === f) || c.options[0];
}

/** 들어갈 조항(고정 + 고른 것) 차례대로 [{clause, option, text}] */
export function includedClauses(catalog, picks) {
  const out = [];
  for (const c of catalog.clauses) {
    if (c.fixed) { const o = fixedOption(c, picks); out.push({ clause: c, option: o, text: o.text }); continue; }
    const p = picks[c.id];
    if (!p || p.opt === "none") continue;
    const o = c.options.find((x) => x.id === p.opt);
    if (!o) continue;
    out.push({ clause: c, option: o, text: fillText(o, p.inputs) });
  }
  return out;
}

export const ASSET_KINDS = ["부동산", "예금·현금", "주식·투자", "자동차", "사업체", "보험·연금", "빚", "부모 등의 지원", "기타"];
export const ASSET_TAGS = ["각자", "공유", "함께 갚음", "자녀 몫"];

/** 확정 문서 글. 이 글의 SHA-256이 문서 지문이다. 줄 규칙: "# " 제목, "## " 조 제목, "| " 표 줄, "[서명란]"(인감)·"[서명란:서명]"(서명만), 빈 줄, 나머지는 문단. */
export function buildDocument(catalog, { nameA, nameB, picks, assetsA, assetsB, date }) {
  const L = [];
  L.push(`# ${catalog.title}`);
  L.push("");
  L.push(`갑: ${nameA}`);
  L.push(`을: ${nameB}`);
  L.push("");
  L.push(catalog.preamble);
  L.push("");
  includedClauses(catalog, picks).forEach((x, i) => {
    L.push(`## 제${i + 1}조(${x.clause.title})`);
    L.push(x.text);
    L.push("");
  });
  L.push(`작성일: ${date}`);
  L.push("");
  L.push(signLine(picks));
  L.push("");
  L.push("## 별지 재산목록");
  L.push("| 사람 | 종류 | 내용 | 금액(원) | 구분 |");
  const rows = [...(assetsA || []).map((a) => ["갑", a]), ...(assetsB || []).map((a) => ["을", a])];
  if (rows.length === 0) L.push("| - | - | 적은 재산 없음 | - | - |");
  for (const [who, a] of rows) {
    const clean = (s) => String(s || "").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
    L.push(`| ${who} | ${clean(a.kind)} | ${clean(a.title) || "-"} | ${a.amount ? won(a.amount) : "-"} | ${clean(a.tag) || "각자"} |`);
  }
  return L.join("\n");
}

/** 서명란 줄: 등기하지 않기(register B)면 서명만, 그 밖엔 인감 날인 */
export function signLine(picks) {
  return picks?.register?.opt === "B" ? "[서명란:서명]" : "[서명란]";
}

/** 전자서명 {hash, at:"2026-12-10 21:40", path:"M12 40L13 41…"}: 그림은 가로 300·세로 100 칸 좌표. 확정 문서 지문(hash)에 묶인다. */
export const SIGN_W = 300, SIGN_H = 100;
export function validSign(s, hash) {
  return !!s && typeof s === "object" && s.hash === hash && /^[0-9a-f]{64}$/.test(hash || "")
    && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s.at || "") && /^M[0-9 ML]{3,24000}$/.test(s.path || "");
}
/** 획들([[x,y],…] 300×100 칸) → 그림 길 글자 */
export function strokesToPath(strokes) {
  const c = (v, m) => Math.max(0, Math.min(m, Math.round(v)));
  return strokes.filter((s) => s.length).map((s) => s.map(([x, y], i) => `${i ? "L" : "M"}${c(x, SIGN_W)} ${c(y, SIGN_H)}`).join("")).join("");
}
/** 서명 그림 SVG(검사한 길만 넣는다) */
export function signSvg(path) {
  return `<svg class="esign" viewBox="0 0 ${SIGN_W} ${SIGN_H}" width="210" height="70" xmlns="http://www.w3.org/2000/svg"><path d="${path}" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
/** 지금 시각 "2026-12-10 21:40"(이 기기 시간) */
export function signNow(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "2026-12-10" → "2026년 12월 10일" */
export function koDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

/** 확정 문서 글 → 인쇄용 HTML 조각 (짝 웹·PDF 미리보기) */
export function documentToHtml(text, { nameA = "", nameB = "", hash = "", signA = null, signB = null } = {}) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (!/^[0-9a-f]{64}$/.test(hash)) hash = "";
  const out = [];
  let table = null;
  const flush = () => { if (table) { out.push(`<table>${table.join("")}</table>`); table = null; } };
  for (const line of text.split("\n")) {
    if (line.startsWith("| ")) {
      const cells = line.slice(2, -2).split(" | ").map(esc);
      if (!table) { table = [`<tr>${cells.map((c) => `<th>${c}</th>`).join("")}</tr>`]; continue; }
      table.push(`<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`);
      continue;
    }
    flush();
    if (line.startsWith("# ")) out.push(`<h1>${esc(line.slice(2))}</h1>`);
    else if (line.startsWith("## ")) out.push(`<h2>${esc(line.slice(3))}</h2>`);
    else if (line === "[서명란]") {
      const box = (who, n) => `<div class="sign"><div><b>${who}</b> 성명 ${esc(n)}</div><div>주소 <span class="blank"></span></div><div>주민등록번호 <span class="blank short"></span></div><div class="seal">(인감 날인)</div></div>`;
      out.push(`<div class="signs">${box("갑", nameA)}${box("을", nameB)}</div>`);
    } else if (line === "[서명란:서명]") {
      const box = (who, n, s) => `<div class="sign"><div><b>${who}</b> 성명 ${esc(n)}</div>${validSign(s, hash) ? `<div class="esign-box">${signSvg(s.path)}</div><div class="esign-at">전자서명 ${s.at}</div>` : `<div class="seal">(서명)</div>`}</div>`;
      out.push(`<div class="signs">${box("갑", nameA, signA)}${box("을", nameB, signB)}</div>`);
    } else if (line.trim() === "") continue;
    else out.push(`<p>${esc(line)}</p>`);
  }
  flush();
  if (hash) out.push(`<p class="hash">문서 지문(SHA-256) ${hash.slice(0, 16)}…${hash.slice(-8)} · 두 사람의 문서 지문이 같으면 같은 내용입니다.</p>`);
  return out.join("\n");
}

// ---------- 서버 ----------
export function api(base) {
  const j = async (r) => { if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status }); return r.status === 204 ? null : r.json(); };
  return {
    create: (id, ownerToken, partnerToken, readToken) => fetch(`${base}/api/rooms`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, ownerToken, partnerToken, readToken }) }).then(j),
    get: (id, token) => fetch(`${base}/api/rooms/${id}`, { headers: { authorization: `Bearer ${token}` } }).then(j),
    put: (id, slot, token, box, final = false) => fetch(`${base}/api/rooms/${id}/${slot}`, { method: "PUT", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ ...box, final }) }).then(j),
    del: (id, token) => fetch(`${base}/api/rooms/${id}`, { method: "DELETE", headers: { authorization: `Bearer ${token}` } }).then(j),
  };
}
