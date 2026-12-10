// 짝 화면: 링크 #roomId.secret + PIN → 이 브라우저에서만 풀고, 내 칸(partner)만 암호화해 올린다.
import * as core from "./core.js";
import { API_BASE } from "./config.js";

const $ = (id) => document.getElementById(id);
const show = (id) => $(id).classList.remove("hidden");
const hide = (id) => $(id).classList.add("hidden");
/** 요소 만들기(글자는 textContent로만 넣는다 — 짝·주인이 적은 글이 HTML로 해석되지 않게) */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}

const api = core.api(API_BASE);
const link = core.parseLink(location.hash);
// 같은 창에서 다른 초대 링크를 열면 주소의 # 뒤만 바뀌고 페이지는 그대로라, 예전 방이 계속 보인다 → 새로 연다.
addEventListener("hashchange", () => location.reload());
let catalog, keys, owner = null, me = null, myVer = 0, saveTimer = null, editingId = null;

async function init() {
  if (!link) { show("badLink"); return; }
  catalog = await fetch("../data/clauses.json").then((r) => r.json());
  show("pinView");
  const pin = $("pin"), go = $("pinGo");
  pin.addEventListener("input", () => { pin.value = pin.value.replace(/\D/g, "").slice(0, 6); go.disabled = !core.validPin(pin.value); });
  pin.addEventListener("keydown", (e) => { if (e.key === "Enter" && !go.disabled) go.click(); });
  go.addEventListener("click", () => unlock(pin.value));
  try { const saved = sessionStorage.getItem(`pin:${link.roomId}`); if (saved) unlock(saved); } catch {}
  pin.focus();
}

async function unlock(pin) {
  const go = $("pinGo"), err = $("pinErr");
  go.disabled = true; go.textContent = "여는 중…"; hide("pinErr");
  try {
    keys = await core.deriveKeys(link.roomId, link.secret, pin);
    const room = await api.get(link.roomId, keys.readToken);
    if (!room.owner) throw Object.assign(new Error("empty"), { status: 404 });
    owner = await core.open(keys.aesKey, link.roomId, "owner", room.owner);
    me = room.partner ? await core.open(keys.aesKey, link.roomId, "partner", room.partner) : { v: 1, name: "", assets: [], replies: {}, confirmed: null };
    if (!me.name && owner.partnerName) me.name = owner.partnerName;
    try { sessionStorage.setItem(`pin:${link.roomId}`, pin); } catch {}
    hide("pinView"); show("mainView");
    me.openedAt = Date.now();
    render();
    save();
    setInterval(refresh, 20000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  } catch (e) {
    go.disabled = false; go.textContent = "열기";
    if (e.status === 404) { hide("pinView"); show("gone"); return; }
    err.textContent = e.status === 423 ? "PIN을 너무 여러 번 틀려 이 링크가 잠겼어요. 짝에게 새 링크를 받아 주세요."
      : (!e.status || e.status === 403) ? "PIN이 맞지 않아요. 짝에게 다시 확인해 주세요." : "서버에 닿지 못했어요. 잠시 뒤 다시 해 주세요.";
    show("pinErr");
    try { sessionStorage.removeItem(`pin:${link.roomId}`); } catch {}
  }
}

async function refresh() {
  try {
    const room = await api.get(link.roomId, keys.readToken);
    if (room.owner) { owner = await core.open(keys.aesKey, link.roomId, "owner", room.owner); if (!padOpen) render(); } // 서명 그리는 중엔 다시 그리지 않는다
  } catch (e) { if (e.status === 404) { hide("mainView"); show("gone"); } }
}

function save() {
  clearTimeout(saveTimer);
  $("saveState").textContent = "저장 중…";
  saveTimer = setTimeout(async () => {
    try {
      me.updatedAt = Date.now();
      const box = await core.seal(keys.aesKey, link.roomId, "partner", me);
      const r = await api.put(link.roomId, "partner", keys.partnerToken, box, bothConfirmed());
      myVer = r.ver;
      $("saveState").textContent = "짝에게 보냈어요";
    } catch {
      $("saveState").textContent = "보내지 못했어요. 인터넷 연결을 확인해 주세요.";
    }
  }, 700);
}

// ---------- 화면 ----------
const visible = (c) => !c.fixed && (!c.remarriage || owner.diag?.remarriage || owner.diag?.priorKids);
const included = () => catalog.clauses.filter((c) => visible(c) && owner.picks[c.id] && owner.picks[c.id].opt !== "none");
const replyOf = (id) => { const r = me.replies[id]; return r && r.sig === core.pickSig(owner.picks[id]) ? r : null; };
const bothConfirmed = () => !!(owner?.final && owner.confirmed === owner.final.hash && me.confirmed === owner.final.hash);

function render() {
  const on = owner.name || "짝";
  $("hello").textContent = `${on} 님이 초대했어요`;
  $("ownerName2").textContent = on;
  $("legal").textContent = catalog.legalNotice;
  const nameInput = $("myName");
  if (document.activeElement !== nameInput) nameInput.value = me.name || "";

  // 대화 메모
  const notes = Object.entries(owner.cardNotes || {}).filter(([, v]) => v);
  $("notes").replaceChildren(notes.length ? h("div", { class: "card" }, notes.map(([, v]) => h("p", {}, `“${v}”`)), h("p", { class: "small" }, `${on} 님이 대화 카드에 남긴 메모예요.`)) : h("p", { class: "small" }, "아직 메모가 없어요."));

  // 조항
  const list = included();
  const answered = list.filter((c) => replyOf(c.id)).length;
  $("clauseCount").textContent = `${answered}/${list.length} 답함`;
  $("partyNote").textContent = `약정서에서 갑은 ${on} 님, 을은 나(${me.name || "짝"})예요.`;
  $("clauses").replaceChildren(...(list.length ? list.map(clauseCard) : [h("p", { class: "small" }, `${on} 님이 아직 조항을 고르지 않았어요.`)]));
  $("fixed").replaceChildren(...catalog.clauses.filter((c) => c.fixed).map((c) => h("div", { class: "clause" }, h("h3", {}, c.title), h("p", { class: "text" }, core.fixedOption(c, owner.picks).text))));
  $("blocked").replaceChildren(...catalog.blocked.map((b) => h("div", { class: "clause" }, h("h3", {}, b.title), h("p", { class: "text" }, b.why))));

  // 재산
  $("myAssets").replaceChildren(...(me.assets.length ? me.assets.map((a) => assetRow(a, true)) : [h("p", { class: "small" }, "아직 적지 않았어요.")]));
  $("ownerAssets").replaceChildren(...((owner.assets || []).length ? owner.assets.map((a) => assetRow(a, false)) : [h("p", { class: "small" }, "아직 적지 않았어요.")]));

  renderConfirm();
}

function clauseCard(c) {
  const pick = owner.picks[c.id];
  const opt = c.options.find((o) => o.id === pick.opt);
  const r = replyOf(c.id);
  const memo = h("textarea", { "aria-label": `${c.title} 메모`, placeholder: "다시 얘기하고 싶은 점(짝에게 보여요)", maxlength: 300 });
  memo.value = r?.memo || "";
  const setReply = (status) => {
    me.replies[c.id] = { status, sig: core.pickSig(pick), memo: status === "talk" ? memo.value.trim() : "" };
    if (me.confirmed) me.confirmed = null;
    save(); render();
  };
  memo.addEventListener("change", () => { if (replyOf(c.id)?.status === "talk") setReply("talk"); });
  const badge = r ? (r.status === "ok" ? h("span", { class: "tag" }, "좋아요") : h("span", { class: "tag warn" }, "다시 얘기해요")) : h("span", { class: "tag muted" }, "답 전");
  return h("div", { class: "card clause" },
    h("div", { class: "row" }, h("div", { class: "grow" }, h("h3", {}, c.title), h("div", { class: "opt" }, opt?.label || "")), badge),
    h("p", { class: "text" }, opt ? core.fillText(opt, pick.inputs) : ""),
    c.explain ? h("p", { class: "small" }, c.explain) : null,
    h("div", { class: "two" },
      h("button", { class: r?.status === "ok" ? "" : "ghost", "aria-pressed": r?.status === "ok" ? "true" : "false", onclick: () => setReply("ok") }, "좋아요"),
      h("button", { class: r?.status === "talk" ? "" : "ghost", "aria-pressed": r?.status === "talk" ? "true" : "false", onclick: () => setReply("talk") }, "다시 얘기해요")),
    r?.status === "talk" ? h("div", {}, h("label", {}, "메모"), memo,
      h("p", { class: "small" }, `둘이 얘기해 보고 이대로 좋다면 '좋아요'로 바꿔 주세요. ${owner.name || "짝"} 님이 조항을 바꾸면 다시 답해야 해요.`)) : null);
}

function assetRow(a, mine) {
  const amount = a.amount ? `${core.won(a.amount)}원` : "";
  const row = h("div", { class: "card row" },
    h("div", { class: "grow" }, h("strong", {}, a.title || a.kind), h("div", { class: "small" }, `${a.kind} · ${a.tag || "각자"}`)),
    h("span", {}, amount));
  if (mine) {
    row.setAttribute("role", "button"); row.tabIndex = 0;
    row.addEventListener("click", () => openAsset(a.id));
    row.addEventListener("keydown", (e) => { if (e.key === "Enter") openAsset(a.id); });
  }
  return row;
}

function renderConfirm() {
  const box = $("confirmBox");
  const f = owner.final;
  hide("printArea");
  if (!f) {
    const list = included();
    const ok = list.filter((c) => replyOf(c.id)?.status === "ok").length;
    box.replaceChildren(h("p", {}, `모든 조항에 좋아요를 누르면(${ok}/${list.length}) ${owner.name || "짝"} 님이 앱에서 확정을 시작해요.`), h("p", { class: "small" }, "확정하면 두 사람이 같은 약정서 글을 보고, 같은 문서 지문(SHA-256)이 나와요."));
    return;
  }
  core.sha256Hex(f.text).then((hash) => {
    const valid = hash === f.hash;
    const mine = me.confirmed === f.hash;
    const both = valid && mine && owner.confirmed === f.hash;
    const kids = [
      h("p", {}, both ? "둘 다 확정했어요." : mine ? "나는 확정했어요." : `${owner.name || "짝"} 님이 확정했어요. 아래 약정서를 읽고 확정해 주세요.`),
      h("p", { class: "small" }, `문서 지문 ${f.hash.slice(0, 16)}…${f.hash.slice(-8)} — 약정서 글에서 뽑은 확인 번호예요. 짝의 앱 화면과 같으면 두 약정서는 똑같아요.`),
    ];
    if (!valid) kids.push(h("p", { class: "err" }, "문서 지문이 맞지 않아요. 짝에게 다시 확정해 달라고 해 주세요."));
    // 확정 뒤 내 이름·재산이 바뀌면 글이 달라진다
    const expected = core.buildDocument(catalog, { nameA: owner.name, nameB: me.name, picks: Object.fromEntries(Object.entries(owner.picks).filter(([id]) => { const c = catalog.clauses.find((x) => x.id === id); return c && visible(c); })), assetsA: owner.assets || [], assetsB: me.assets, date: f.date });
    const stale = expected !== f.text;
    if (stale) kids.push(h("p", { class: "err" }, "확정한 뒤 내 이름이나 재산이 바뀌었어요. 짝이 앱에서 다시 확정하면 여기서도 다시 확정할 수 있어요."));
    if (valid && !mine && !stale) kids.push(h("button", { onclick: () => { me.confirmed = f.hash; save(); render(); } }, "이 내용으로 확정"));
    if (mine) kids.push(h("button", { class: "ghost", onclick: () => {
      if (!confirm(both ? "확정을 취소할까요? 둘 다 확정한 약정서가 풀리고, 고친 뒤 둘 다 다시 확정해야 해요." : "확정을 취소할까요?")) return;
      me.confirmed = null; me.sign = null; save(); render();
    } }, both ? "확정 취소하고 고치기" : "확정 취소"));
    if (both && owner.picks?.register?.opt === "B") kids.push(signPanel(f.hash));
    if (both && owner.unlocked) {
      kids.push(h("button", { onclick: () => window.print() }, "약정서 인쇄·PDF로 저장"));
      kids.push(h("p", { class: "small" }, "인쇄 창에서 'PDF로 저장'을 고르면 파일로 받을 수 있어요. 주소·주민등록번호는 손으로 적어요."));
    } else if (both) {
      kids.push(h("p", { class: "small" }, `${owner.name || "짝"} 님이 앱에서 확정 약정서를 받으면 여기서도 인쇄할 수 있어요(커플당 한 번 구매, 나는 내지 않아요).`));
    }
    box.replaceChildren(...kids);
    const doc = $("doc");
    doc.innerHTML = core.documentToHtml(f.text, { nameA: owner.name, nameB: me.name, hash: f.hash, signA: owner.sign, signB: me.sign }); // documentToHtml이 글자를 이스케이프한다
    show("printArea");
  });
}

// ---------- 전자서명 (등기하지 않기를 골랐을 때, 둘 다 확정한 뒤) ----------
let padStrokes = [], padOpen = false;
function signPanel(hash) {
  const mine = core.validSign(me.sign, hash), theirs = core.validSign(owner.sign, hash);
  const wrap = h("div", { class: "esign-panel" },
    h("h3", {}, "전자서명"),
    h("p", { class: "small" }, `${owner.name || "짝"}(갑): ${theirs ? `서명했어요 · ${owner.sign.at}` : "아직 안 했어요"}`),
    h("p", { class: "small" }, `나(을): ${mine ? `서명했어요 · ${me.sign.at}` : "아직 안 했어요"}`));
  if (!padOpen) {
    wrap.append(h("button", { onclick: () => { padOpen = true; padStrokes = []; render(); } }, mine ? "서명 다시 하기" : "여기에 서명하기"));
    wrap.append(h("p", { class: "small" }, "서명은 이 약정서(문서 지문)에만 붙고, 확정을 취소하면 풀려요. 서명 그림도 이 브라우저에서 잠가서 보내요."));
    return wrap;
  }
  const cv = h("canvas", { class: "esign-pad", width: core.SIGN_W * 2, height: core.SIGN_H * 2 });
  const ctx = cv.getContext("2d");
  const draw = () => {
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#111";
    for (const s of padStrokes) { ctx.beginPath(); s.forEach(([x, y], i) => (i ? ctx.lineTo(x * 2, y * 2) : ctx.moveTo(x * 2, y * 2))); if (s.length === 1) ctx.lineTo(s[0][0] * 2 + 0.1, s[0][1] * 2); ctx.stroke(); }
  };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * core.SIGN_W, (e.clientY - r.top) / r.height * core.SIGN_H]; };
  let down = false;
  cv.addEventListener("pointerdown", (e) => { down = true; cv.setPointerCapture(e.pointerId); padStrokes.push([at(e)]); draw(); });
  cv.addEventListener("pointermove", (e) => {
    if (!down) return;
    const s = padStrokes[padStrokes.length - 1], p = at(e), l = s[s.length - 1];
    if (Math.abs(l[0] - p[0]) < 1 && Math.abs(l[1] - p[1]) < 1) return;
    s.push(p); draw();
  });
  const up = () => { down = false; };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  setTimeout(draw, 0);
  wrap.append(h("p", { class: "small" }, `${me.name || "내"} 이름을 아래 칸에 써요.`), cv,
    h("div", { class: "row" },
      h("button", { class: "ghost", onclick: () => { padStrokes = []; draw(); } }, "지우기"),
      h("button", { class: "ghost", onclick: () => { padOpen = false; render(); } }, "닫기"),
      h("button", { onclick: () => {
        if (padStrokes.flat().length < 5) return;
        me.sign = { hash, at: core.signNow(), path: core.strokesToPath(padStrokes) };
        padOpen = false; save(); render();
      } }, "서명 저장")));
  return wrap;
}

// ---------- 재산 편집 ----------
function openAsset(id) {
  editingId = id;
  const a = me.assets.find((x) => x.id === id) || { kind: "예금·현금", title: "", amount: 0, tag: "각자" };
  $("aKind").replaceChildren(...core.ASSET_KINDS.map((k) => h("option", { value: k, selected: k === a.kind }, k)));
  const tags = core.ASSET_TAGS.filter((t) => t !== "자녀 몫" || owner.diag?.remarriage || owner.diag?.priorKids);
  $("aTag").replaceChildren(...tags.map((t) => h("option", { value: t, selected: t === a.tag }, t)));
  $("aTitle").value = a.title || "";
  $("aAmount").value = a.amount ? core.won(a.amount) : "";
  $("aDelete").classList.toggle("hidden", !id);
  $("assetDlg").showModal();
}
$("aAmount").addEventListener("input", (e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 13); e.target.value = d ? core.won(Number(d)) : ""; });
$("addAsset").addEventListener("click", () => openAsset(null));
$("assetDlg").addEventListener("close", () => {
  const v = $("assetDlg").returnValue;
  if (v === "ok") {
    const a = { id: editingId || core.randomB64u(9), kind: $("aKind").value, title: $("aTitle").value.trim().slice(0, 60), amount: Number($("aAmount").value.replace(/\D/g, "")) || 0, tag: $("aTag").value };
    const i = me.assets.findIndex((x) => x.id === a.id);
    if (i >= 0) me.assets[i] = a; else me.assets.push(a);
  } else if (v === "delete") {
    me.assets = me.assets.filter((x) => x.id !== editingId);
  } else return;
  me.confirmed = null;
  save(); render();
});
$("myName").addEventListener("change", (e) => { me.name = e.target.value.trim().slice(0, 20); me.confirmed = null; save(); render(); });
$("wipe").addEventListener("click", async () => {
  if (!confirm("공유를 끊고 서버의 암호문을 지울까요? 짝의 앱에서도 더 이상 내 답을 받지 못해요.")) return;
  try { await api.del(link.roomId, keys.partnerToken); } catch {}
  try { sessionStorage.removeItem(`pin:${link.roomId}`); } catch {}
  hide("mainView"); show("gone");
});

init();
