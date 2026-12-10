// 결혼 전 돈 궁합 테스트. 답은 링크(# 뒤)에만 담기고 서버로 가지 않는다.
import { APP_STORE_URL, PLAY_URL } from "./config.js";

const $ = (id) => document.getElementById(id);
const T = await fetch("data/test.json").then((r) => r.json());
const Q = T.questions;
const N = Q.length;
const valid = (s) => typeof s === "string" && s.length === N && /^[1-4]+$/.test(s);

let answers = [];
let from = null;   // 짝이 먼저 한 답
let step = 0;

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v; else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}
const only = (id) => { for (const s of ["intro", "quiz", "solo", "pair"]) $(s).hidden = s !== id; window.scrollTo(0, 0); };
const base = () => location.href.split("#")[0];
// 남에게 보내는 링크엔 내가 들어온 주소의 ?ref=를 넘기지 않고, 어디서 퍼졌는지만 새로 단다.
const shareBase = (ref) => `${location.origin}${location.pathname}?ref=${ref}`;

// ---------- 시작 ----------
function route() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const pair = (hash.get("pair") || "").split(".");
  if (pair.length === 2 && valid(pair[0]) && valid(pair[1])) { showPair(pair[0], pair[1]); return; }
  from = valid(hash.get("from")) ? hash.get("from") : null;
  $("fromBox").hidden = !from;
  only("intro");
}
// 문항마다 기록을 쌓아 브라우저 뒤로(안드로이드 뒤로·밀어서 뒤로)가 이전 문항으로 가게 한다(2026-12-10 버그찾기 4번)
$("start").addEventListener("click", () => { answers = []; step = 0; history.pushState({ quiz: 0 }, ""); only("quiz"); renderQ(); });
$("back").addEventListener("click", () => history.back());
addEventListener("popstate", (e) => {
  const q = e.state?.quiz;
  if (Number.isInteger(q)) { step = q; only("quiz"); renderQ(); }
  else if (!$("quiz").hidden) only("intro");
});
$("again").addEventListener("click", () => { history.replaceState(null, "", base()); from = null; route(); });

function renderQ() {
  const q = Q[step];
  $("qNum").textContent = `${step + 1} / ${N} · ${q.topic}`;
  $("qText").textContent = q.q;
  $("barFill").style.width = `${(step / N) * 100}%`;
  $("bar").setAttribute("aria-valuenow", String(step));
  $("choices").replaceChildren(...q.a.map((label, i) => h("button", {
    role: "radio", "aria-checked": String(answers[step] === i + 1),
    onclick: () => { answers[step] = i + 1; if (step < N - 1) { step++; history.pushState({ quiz: step }, ""); renderQ(); } else finish(); },
  }, label)));
  $("qText").focus({ preventScroll: true });
}

function typeOf(s) {
  const avg = [...s].reduce((a, c) => a + Number(c), 0) / N;
  return T.types.find((t) => avg <= t.max) || T.types[T.types.length - 1];
}

function finish() {
  const mine = answers.join("");
  if (from) { history.replaceState(null, "", `${base()}#pair=${from}.${mine}`); showPair(from, mine); return; }
  const t = typeOf(mine);
  $("soloType").textContent = t.name;
  $("soloDesc").textContent = t.desc;
  $("sendPartner").onclick = () => share(`${shareBase("partner")}#from=${mine}`, "결혼 전 돈 궁합 테스트, 너도 해 줘! 내 답은 끝나고 같이 보여.", "copied1");
  only("solo");
}

// ---------- 결과 ----------
function compat(a, b) {
  let sum = 0;
  for (let i = 0; i < N; i++) sum += 1 - Math.abs(Number(a[i]) - Number(b[i])) / 3;
  return Math.round((sum / N) * 100);
}

function showPair(a, b) {
  const score = compat(a, b);
  const p = T.pairs.find((x) => score >= x.min);
  $("score").textContent = `${score}%`;
  $("pairName").textContent = p.name;
  $("pairDesc").textContent = p.desc;
  const diffs = Q.map((q, i) => ({ q, a: Number(a[i]), b: Number(b[i]), d: Math.abs(Number(a[i]) - Number(b[i])) }))
    .filter((x) => x.d > 0).sort((x, y) => y.d - x.d).slice(0, 3);
  $("diffs").replaceChildren(...(diffs.length ? diffs.map((x) => h("div", { class: "card diff" },
    h("strong", {}, x.q.topic),
    h("div", { class: "who" }, h("b", {}, "먼저"), h("span", {}, x.q.a[x.a - 1])),
    h("div", { class: "who" }, h("b", {}, "나중"), h("span", {}, x.q.a[x.b - 1])))) : [h("p", { class: "sub" }, "18문항 모두 같은 답이에요. 이 생각 그대로 문서로 남겨 두세요.")]));
  drawCard(score, p, diffs);
  $("shareLink").onclick = () => share(`${shareBase("share")}#pair=${a}.${b}`, `우리 돈 궁합 ${score}% · ${p.name}`, "copied2");
  $("shareImg").onclick = () => shareImage(score);
  $("appIos").href = APP_STORE_URL;
  $("appAndroid").href = PLAY_URL;
  only("pair");
}

function drawCard(score, p, diffs) {
  const c = $("card"), g = c.getContext("2d");
  const font = (w, s) => `${w} ${s}px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif`;
  g.fillStyle = "#f4f2f3"; g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = "#ffffff"; roundRect(g, 60, 60, 960, 1230, 48); g.fill();
  g.fillStyle = "#7d3c6b"; g.font = font(800, 40); g.fillText("프리웨딩", 120, 160);
  g.fillStyle = "#6b6268"; g.font = font(600, 40); g.fillText("우리 돈 궁합", 120, 290);
  g.fillStyle = "#7d3c6b"; g.font = font(800, 220); g.fillText(`${score}%`, 108, 500);
  g.fillStyle = "#1f1a1d"; g.font = font(800, 64); g.fillText(p.name, 120, 610);
  g.fillStyle = "#6b6268"; g.font = font(500, 36);
  wrap(g, p.desc, 120, 680, 840, 52, 2);
  g.fillStyle = "#1f1a1d"; g.font = font(700, 40); g.fillText(diffs.length ? "미리 정해 둘 것" : "다른 답 없음", 120, 860);
  g.font = font(600, 38);
  diffs.forEach((d, i) => {
    g.fillStyle = "#f3e8ef"; roundRect(g, 120, 900 + i * 96, 840, 76, 38); g.fill();
    g.fillStyle = "#7d3c6b"; g.fillText(d.q.topic, 156, 951 + i * 96);
  });
  g.fillStyle = "#6b6268"; g.font = font(500, 30); g.fillText("결혼 전 돈 궁합 테스트 · giroklabs.github.io/prewedding", 120, 1230);
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function wrap(g, text, x, y, max, lh, lines) {
  let line = "", n = 0;
  for (const ch of text) {
    if (g.measureText(line + ch).width > max) { g.fillText(line, x, y + n * lh); line = ch; if (++n >= lines) return; } else line += ch;
  }
  g.fillText(line, x, y + n * lh);
}

async function share(url, text, msgId) {
  try {
    if (navigator.share) { await navigator.share({ title: "결혼 전 돈 궁합 테스트", text, url }); return; }
  } catch (e) { if (e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); $(msgId).textContent = "링크를 복사했어요. 카톡에 붙여 넣어 보내요."; }
  catch { $(msgId).textContent = url; }
}

async function shareImage(score) {
  const blob = await new Promise((ok) => $("card").toBlob(ok, "image/png"));
  const file = new File([blob], `돈궁합_${score}.png`, { type: "image/png" });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "우리 돈 궁합" }); return; }
  } catch (e) { if (e.name === "AbortError") return; }
  const a = h("a", { href: URL.createObjectURL(blob), download: file.name });
  document.body.append(a); a.click(); a.remove();
  $("copied2").textContent = "결과 카드를 저장했어요.";
}

addEventListener("hashchange", route);
route();
