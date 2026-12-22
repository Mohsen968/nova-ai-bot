const MODEL = "@cf/zai-org/glm-4.7-flash";
const recentRequests = new Map();

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function allowed(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const fresh = (recentRequests.get(ip) || []).filter((t) => now - t < 60_000);
  if (fresh.length >= 8) return false;
  fresh.push(now);
  recentRequests.set(ip, fresh);
  if (recentRequests.size > 2000) {
    for (const [key, values] of recentRequests) {
      if (!values.some((t) => now - t < 60_000)) recentRequests.delete(key);
    }
  }
  return true;
}

async function ensureSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    owner_hash TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT 'گفتگوی جدید',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user','assistant')),
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
  )`).run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, id)").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_conversations_owner ON conversations(owner_hash, updated_at)").run();
}

async function ownerHash(token) {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function validToken(token) {
  return typeof token === "string" && token.length >= 40 && token.length <= 200;
}

const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#090d18"><title>NOVA | دستیار هوشمند</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 50% -10%,#24345b 0,#0a1020 48%,#070b13 100%);color:#eef3ff;font-family:Tahoma,Arial,sans-serif;display:flex;justify-content:center;padding:18px}.app{width:min(100%,760px);height:min(920px,calc(100vh - 36px));min-height:520px;display:flex;flex-direction:column;background:#101827ef;border:1px solid #293650;border-radius:24px;overflow:hidden;box-shadow:0 24px 80px #0008}.top{display:flex;align-items:center;gap:13px;padding:15px 18px;border-bottom:1px solid #26334a}.logo{width:43px;height:43px;border-radius:14px;background:linear-gradient(135deg,#8265ff,#26c8d8);display:grid;place-items:center;font-size:23px;font-weight:bold}.brand{font-weight:bold;font-size:18px}.sub{color:#8fa4c4;font-size:11px;margin-top:5px}.online{margin-right:auto;display:flex;align-items:center;gap:7px;color:#8ee4b5;font-size:11px}.dot{width:7px;height:7px;background:#39d98a;border-radius:50%;box-shadow:0 0 10px #39d98a}.toolbar{display:flex;gap:8px;padding:10px 14px;border-bottom:1px solid #202e43}.toolbar select,.toolbar button{background:#17243a;color:#dce7ff;border:1px solid #34445f;border-radius:10px;padding:9px;font:12px Tahoma}.toolbar select{flex:1;min-width:0}.toolbar button{white-space:nowrap}.messages{flex:1;overflow:auto;padding:20px;display:flex;flex-direction:column;gap:14px}.welcome{margin:auto;text-align:center;max-width:430px;color:#aab8d0;line-height:2}.welcome strong{display:block;color:#f1f5ff;font-size:25px;margin-bottom:8px}.bubble{max-width:88%;padding:12px 15px;border-radius:17px;line-height:1.9;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px}.user{align-self:flex-start;background:#293b61;border:1px solid #3c527e;border-bottom-right-radius:5px}.assistant{align-self:flex-end;background:#182337;border:1px solid #2a3a55;border-bottom-left-radius:5px}.composer{padding:14px;border-top:1px solid #26334a;display:flex;gap:9px;background:#0d1421}.composer textarea{flex:1;resize:none;max-height:120px;min-height:48px;border:1px solid #34445f;border-radius:14px;background:#111c2d;color:#fff;padding:13px;font:14px Tahoma;outline:none}.composer textarea:focus{border-color:#7c69ed}.send{width:52px;border:0;border-radius:14px;background:linear-gradient(135deg,#7960ef,#299dbb);color:white;font-size:20px}.send:disabled{opacity:.5}.typing{color:#91a5c4;font-size:12px;padding:0 20px 10px}.foot{text-align:center;color:#71829f;font-size:10px;padding:0 10px 10px}@media(max-width:520px){body{padding:0}.app{height:100dvh;min-height:0;border-radius:0;border:0}.messages{padding:15px}.bubble{max-width:94%}}
</style></head>
<body><main class="app">
<header class="top"><div class="logo">N</div><div><div class="brand">NOVA</div><div class="sub">دستیار هوشمند شخصی • حافظه دائمی</div></div><div class="online"><span class="dot"></span> آنلاین</div></header>
<div class="toolbar"><select id="conversation" aria-label="گفتگوهای قبلی"></select><button id="diagnose" type="button">آزمایش اتصال</button><button id="newChat" type="button">＋ گفتگوی جدید</button></div>
<section class="messages" id="messages"><div class="welcome" id="welcome"><strong>سلام، من NOVA هستم</strong>گفتگوهایت ذخیره می‌شوند؛ هر وقت برگشتی ادامه می‌دهیم.</div></section>
<div class="typing" id="typing" hidden>نووا در حال فکر کردن است...</div>
<form class="composer" id="form"><textarea id="input" rows="1" maxlength="1600" placeholder="پیامت را بنویس..." required></textarea><button class="send" id="send" aria-label="ارسال">➤</button></form>
<div class="foot">گفتگوها در حافظه ابری خصوصی این مرورگر ذخیره می‌شوند.</div>
</main>
<script>
const $=id=>document.getElementById(id);
const messagesEl=$('messages'),input=$('input'),form=$('form'),send=$('send'),typing=$('typing'),conversationSelect=$('conversation');
let conversationId=null;
const tokenKey='nova_owner_token_v1';
function getToken(){let t=localStorage.getItem(tokenKey);if(!t){const b=new Uint8Array(32);crypto.getRandomValues(b);t=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem(tokenKey,t);}return t;}
const token=getToken();
async function api(path,options={}){let r;try{r=await fetch(path,{...options,headers:{'Content-Type':'application/json',...(options.headers||{})}});}catch(e){throw new Error('ارتباط شبکه برقرار نشد؛ اتصال اینترنت را بررسی کن.');}const raw=await r.text();let data;try{data=JSON.parse(raw);}catch{throw new Error('سرور پاسخ قابل‌خواندن نداد (HTTP '+r.status+').');}if(!r.ok)throw new Error(data.error||('خطای سرور (HTTP '+r.status+')'));return data;}
function clearMessages(){messagesEl.innerHTML='<div class="welcome" id="welcome"><strong>سلام، من NOVA هستم</strong>هر چیزی می‌خواهی بپرس؛ از همین‌جا شروع کنیم.</div>';}
function addBubble(role,text){const welcome=$('welcome');if(welcome)welcome.remove();const el=document.createElement('div');el.className='bubble '+role;el.textContent=text;messagesEl.appendChild(el);messagesEl.scrollTop=messagesEl.scrollHeight;return el;}
async function loadConversations(selectId){const data=await api('/api/conversations?token='+encodeURIComponent(token));conversationSelect.innerHTML='';for(const c of data.conversations){const o=document.createElement('option');o.value=c.id;o.textContent=c.title;conversationSelect.appendChild(o);}if(!data.conversations.length){await newConversation();return;}conversationId=selectId&&data.conversations.some(c=>c.id===selectId)?selectId:data.conversations[0].id;conversationSelect.value=conversationId;await loadHistory();}
async function newConversation(){const d=await api('/api/conversations',{method:'POST',body:JSON.stringify({token})});conversationId=d.id;await loadConversations(conversationId);input.focus();}
async function loadHistory(){clearMessages();const d=await api('/api/history?token='+encodeURIComponent(token)+'&id='+encodeURIComponent(conversationId));for(const m of d.messages)addBubble(m.role,m.content);}
conversationSelect.addEventListener('change',async()=>{conversationId=conversationSelect.value;try{await loadHistory();}catch(e){addBubble('assistant','خطا: '+e.message);}});
$('newChat').addEventListener('click',async()=>{try{await newConversation();}catch(e){addBubble('assistant','خطا: '+e.message);}});\n$('diagnose').addEventListener('click',async()=>{const b=$('diagnose');b.disabled=true;b.textContent='در حال آزمایش...';try{const d=await api('/api/diagnostics',{method:'POST',body:JSON.stringify({token})});addBubble('assistant','نتیجه آزمایش اتصال:\\nپایگاه‌داده: '+d.database+'\\nهوش مصنوعی: '+d.ai+'\\nمدل: '+d.model+'\\nنمونه پاسخ: '+d.sample);}catch(e){addBubble('assistant','آزمایش ناموفق بود:\\n'+e.message);}finally{b.disabled=false;b.textContent='آزمایش اتصال';}});
form.addEventListener('submit',async e=>{e.preventDefault();const text=input.value.trim();if(!text||send.disabled)return;const pendingBubble=addBubble('user',text);send.disabled=true;typing.hidden=false;try{const d=await api('/api/chat',{method:'POST',body:JSON.stringify({token,conversationId,message:text})});addBubble('assistant',d.answer);input.value='';try{await loadConversations(conversationId);}catch(refreshError){addBubble('assistant','پاسخ دریافت شد؛ فقط فهرست گفتگوها تازه نشد. صفحه را بعداً بازخوانی کن.');}}catch(err){if(pendingBubble.isConnected)pendingBubble.remove();addBubble('assistant','پیامت ارسال نشد و در کادر ورودی نگه داشته شد.\nعلت: '+err.message+'\nبعد از رفع خطا دوباره ارسال کن.');}finally{typing.hidden=true;send.disabled=false;input.focus();}});
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();form.requestSubmit();}});
loadConversations().catch(e=>{clearMessages();addBubble('assistant','راه‌اندازی حافظه با خطا روبه‌رو شد: '+e.message+'\nاتصال D1 با نام DB را بررسی کن.');});
</script></body></html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      if (!env.DB) return json({ error: "اتصال پایگاه‌داده DB پیدا نشد. Binding را بررسی کن." }, 503);
      try { await ensureSchema(env.DB); } catch (error) {
        console.error("NOVA D1 schema error", error);
        return json({ error: "ساختار حافظه آماده نشد. اتصال D1 را بررسی کن." }, 503);
      }

      if (request.method === "GET" && url.pathname === "/api/health") {
        return json({ app: "NOVA", status: "online", ai: Boolean(env.AI), memory: true, model: MODEL });
      }

      if (request.method === "POST" && url.pathname === "/api/diagnostics") {
        let body; try { body = await request.json(); } catch { return json({ error: "درخواست نامعتبر است." }, 400); }
        if (!validToken(body.token)) return json({ error: "شناسه حافظه نامعتبر است." }, 400);
        if (!allowed(request)) return json({ error: "محدودیت موقت درخواست؛ یک دقیقه دیگر تلاش کن." }, 429);
        let stage = "database";
        try {
          const hash = await ownerHash(body.token);
          await env.DB.prepare("SELECT COUNT(*) AS total FROM conversations WHERE owner_hash = ?").bind(hash).first();
          stage = "ai";
          const result = await env.AI.run(MODEL, {
            messages: [
              { role: "system", content: "Reply with one short Persian word." },
              { role: "user", content: "فقط بنویس: آماده" }
            ],
            max_completion_tokens: 80,
            temperature: 0.2
          });
          const raw = result?.choices?.[0]?.message?.content ?? result?.response ?? result?.output_text ?? "";
          const sample = typeof raw === "string" ? raw : Array.isArray(raw) ? raw.map(p => p?.text || "").join("") : "";
          if (!sample.trim()) throw new Error("مدل پاسخ متنی برنگرداند؛ ساختار خروجی: " + Object.keys(result || {}).join(", "));
          return json({ ok: true, database: "OK", ai: "OK", model: MODEL, sample: sample.trim().slice(0, 120) });
        } catch (error) {
          console.error("NOVA diagnostics error", stage, error);
          const detail = String(error?.message || error || "خطای نامشخص").slice(0, 500);
          return json({ error: "مرحله " + stage + " ناموفق بود: " + detail }, 503);
        }
      }

      if (request.method === "GET" && url.pathname === "/api/conversations") {
        const token = url.searchParams.get("token");
        if (!validToken(token)) return json({ error: "شناسه حافظه نامعتبر است." }, 400);
        const hash = await ownerHash(token);
        const result = await env.DB.prepare("SELECT id, title, updated_at FROM conversations WHERE owner_hash = ? ORDER BY updated_at DESC LIMIT 50").bind(hash).all();
        return json({ conversations: result.results || [] });
      }

      if (request.method === "POST" && url.pathname === "/api/conversations") {
        let body; try { body = await request.json(); } catch { return json({ error: "درخواست نامعتبر است." }, 400); }
        if (!validToken(body.token)) return json({ error: "شناسه حافظه نامعتبر است." }, 400);
        const id = crypto.randomUUID(), now = Date.now(), hash = await ownerHash(body.token);
        await env.DB.prepare("INSERT INTO conversations (id, owner_hash, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(id, hash, "گفتگوی جدید", now, now).run();
        return json({ id });
      }

      if (request.method === "GET" && url.pathname === "/api/history") {
        const token = url.searchParams.get("token"), id = url.searchParams.get("id");
        if (!validToken(token) || !id) return json({ error: "درخواست نامعتبر است." }, 400);
        const hash = await ownerHash(token);
        const owned = await env.DB.prepare("SELECT id FROM conversations WHERE id = ? AND owner_hash = ?").bind(id, hash).first();
        if (!owned) return json({ error: "این گفتگو پیدا نشد." }, 404);
        const result = await env.DB.prepare("SELECT role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY id ASC LIMIT 200").bind(id).all();
        return json({ messages: result.results || [] });
      }

      if (request.method === "POST" && url.pathname === "/api/chat") {
        if (!env.AI) return json({ error: "سرویس هوش مصنوعی فعال نیست." }, 503);
        if (!allowed(request)) return json({ error: "کمی صبر کن و دوباره تلاش کن." }, 429);
        let body; try { body = await request.json(); } catch { return json({ error: "درخواست نامعتبر است." }, 400); }
        if (!validToken(body.token) || typeof body.conversationId !== "string" || typeof body.message !== "string") return json({ error: "اطلاعات گفتگو نامعتبر است." }, 400);
        const message = body.message.trim();
        if (!message || message.length > 1600) return json({ error: "پیام باید بین ۱ تا ۱۶۰۰ نویسه باشد." }, 400);
        const hash = await ownerHash(body.token);
        const owned = await env.DB.prepare("SELECT id, title FROM conversations WHERE id = ? AND owner_hash = ?").bind(body.conversationId, hash).first();
        if (!owned) return json({ error: "گفتگو پیدا نشد؛ یک گفتگوی جدید بساز." }, 404);
        const previous = await env.DB.prepare("SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 11").bind(body.conversationId).all();
        const context = (previous.results || []).reverse().map(m => ({ role: m.role, content: m.content }));
        const now = Date.now();
        await env.DB.prepare("INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?, 'user', ?, ?)").bind(body.conversationId, message, now).run();
        if (owned.title === "گفتگوی جدید") {
          const title = message.slice(0, 42);
          await env.DB.prepare("UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?").bind(title, now, body.conversationId).run();
        } else {
          await env.DB.prepare("UPDATE conversations SET updated_at = ? WHERE id = ?").bind(now, body.conversationId).run();
        }
        try {
          const result = await env.AI.run(MODEL, {
            messages: [
              { role: "system", content: "تو NOVA، یک دستیار هوشمند فارسی‌زبان، دقیق، صمیمی و کاربردی هستی. معمولاً فارسی پاسخ بده، مستقیم و روشن باش، اگر چیزی را نمی‌دانی صادقانه بگو و اطلاعات ساختگی نساز. هیچ‌وقت ادعا نکن به فایل‌ها، حساب‌ها یا دستگاه کاربر دسترسی داری مگر واقعاً از ابزار متصل استفاده شده باشد. از متن گفتگوهای قبلی همین گفتگو برای حفظ پیوستگی استفاده کن. پاسخ‌ها را متناسب با سؤال کوتاه یا مفصل بنویس." },
              ...context,
              { role: "user", content: message }
            ],
            max_tokens: 700,
            temperature: 0.6
          });
          const raw = result?.choices?.[0]?.message?.content ?? result?.response ?? result?.output_text ?? "";
          const answer = typeof raw === "string" ? raw : Array.isArray(raw) ? raw.map(p => p?.text || "").join("") : "";
          if (!answer.trim()) return json({ error: "مدل پاسخ متنی برنگرداند. دوباره تلاش کن." }, 502);
          await env.DB.prepare("INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?, 'assistant', ?, ?)").bind(body.conversationId, answer.trim(), Date.now()).run();
          await env.DB.prepare("UPDATE conversations SET updated_at = ? WHERE id = ?").bind(Date.now(), body.conversationId).run();
          return json({ answer: answer.trim(), model: MODEL });
        } catch (error) {
          console.error("NOVA AI error", error);
          const detail = String(error?.message || error || "خطای نامشخص").slice(0, 500);
          return json({ error: "خطای واقعی Workers AI: " + detail }, 503);
        }
      }
      return json({ error: "Not found" }, 404);
    }

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      return new Response(html, { headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "no-store" } });
    }
    return new Response("Not found", { status: 404 });
  }
};
