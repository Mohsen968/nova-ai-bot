const MODEL = "@cf/zai-org/glm-4.7-flash";
const recentRequests = new Map();

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

function allowed(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 8;
  const old = recentRequests.get(ip) || [];
  const fresh = old.filter((t) => now - t < windowMs);
  if (fresh.length >= maxRequests) return false;
  fresh.push(now);
  recentRequests.set(ip, fresh);
  if (recentRequests.size > 2000) {
    for (const [key, values] of recentRequests) {
      if (!values.some((t) => now - t < windowMs)) recentRequests.delete(key);
    }
  }
  return true;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/health") {
      return json({ app: "NOVA", status: "online", ai: Boolean(env.AI), model: MODEL });
    }

    if (request.method === "POST" && url.pathname === "/api/chat") {
      if (!env.AI) return json({ error: "سرویس هوش مصنوعی هنوز فعال نشده است." }, 503);
      if (!allowed(request)) return json({ error: "کمی صبر کن و دوباره تلاش کن." }, 429);

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "درخواست نامعتبر است." }, 400);
      }

      if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 12) {
        return json({ error: "تاریخچه گفتگو نامعتبر است." }, 400);
      }

      const messages = [];
      for (const item of body.messages) {
        if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") {
          return json({ error: "ساختار پیام نامعتبر است." }, 400);
        }
        const content = item.content.trim();
        if (!content || content.length > 1600) return json({ error: "هر پیام باید حداکثر ۱۶۰۰ نویسه باشد." }, 400);
        messages.push({ role: item.role, content });
      }
      if (messages[messages.length - 1].role !== "user") {
        return json({ error: "آخرین پیام باید از طرف کاربر باشد." }, 400);
      }

      try {
        const result = await env.AI.run(MODEL, {
          messages: [
            {
              role: "system",
              content: "تو NOVA، یک دستیار هوشمند فارسی‌زبان، دقیق، صمیمی و کاربردی هستی. معمولاً فارسی پاسخ بده، مستقیم و روشن باش، اگر چیزی را نمی‌دانی صادقانه بگو و اطلاعات ساختگی نساز. هیچ‌وقت ادعا نکن به فایل‌ها، حساب‌ها یا دستگاه کاربر دسترسی داری مگر واقعاً از ابزار متصل استفاده شده باشد. پاسخ‌ها را متناسب با سؤال کوتاه یا مفصل بنویس."
            },
            ...messages
          ],
          max_tokens: 600,
          temperature: 0.6
        });
        // Cloudflare chat models return OpenAI-compatible choices[0].message.content.
        // Keep response as a fallback for older text-generation response shapes.
        const rawAnswer =
          result?.choices?.[0]?.message?.content ??
          result?.response ??
          result?.output_text ??
          "";
        const answer = typeof rawAnswer === "string"
          ? rawAnswer
          : Array.isArray(rawAnswer)
            ? rawAnswer.map((part) => part?.text || "").join("")
            : "";
        if (!answer.trim()) {
          console.error("NOVA empty model response", JSON.stringify({
            keys: result && typeof result === "object" ? Object.keys(result) : [],
            choiceCount: Array.isArray(result?.choices) ? result.choices.length : 0
          }));
          return json({ error: "مدل پاسخ متنی برنگرداند. لطفاً دوباره تلاش کن." }, 502);
        }
        return json({ answer: answer.trim(), model: MODEL });
      } catch (error) {
        return json({ error: "ارتباط با مدل هوش مصنوعی برقرار نشد. ممکن است سهمیه رایگان امروز تمام شده باشد." }, 503);
      }
    }

    if (request.method !== "GET" || (url.pathname !== "/" && url.pathname !== "/index.html")) {
      return new Response("Not found", { status: 404 });
    }

    const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#090d18"><title>NOVA | دستیار هوشمند</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 50% -10%,#24345b 0,#0a1020 48%,#070b13 100%);color:#eef3ff;font-family:Tahoma,Arial,sans-serif;display:flex;justify-content:center;padding:18px}.app{width:min(100%,760px);height:min(920px,calc(100vh - 36px));min-height:520px;display:flex;flex-direction:column;background:#101827eF;border:1px solid #293650;border-radius:24px;overflow:hidden;box-shadow:0 24px 80px #0008}.top{display:flex;align-items:center;gap:13px;padding:17px 20px;border-bottom:1px solid #26334a}.logo{width:43px;height:43px;border-radius:14px;background:linear-gradient(135deg,#8265ff,#26c8d8);display:grid;place-items:center;font-size:23px;font-weight:bold}.brand{font-weight:bold;font-size:18px}.sub{color:#8fa4c4;font-size:11px;margin-top:5px}.online{margin-right:auto;display:flex;align-items:center;gap:7px;color:#8ee4b5;font-size:11px}.dot{width:7px;height:7px;background:#39d98a;border-radius:50%;box-shadow:0 0 10px #39d98a}.messages{flex:1;overflow:auto;padding:20px;display:flex;flex-direction:column;gap:14px}.welcome{margin:auto;text-align:center;max-width:430px;color:#aab8d0;line-height:2}.welcome strong{display:block;color:#f1f5ff;font-size:25px;margin-bottom:8px}.bubble{max-width:88%;padding:12px 15px;border-radius:17px;line-height:1.9;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px}.user{align-self:flex-start;background:#293b61;border:1px solid #3c527e;border-bottom-right-radius:5px}.assistant{align-self:flex-end;background:#182337;border:1px solid #2a3a55;border-bottom-left-radius:5px}.error{color:#ffb6b6}.composer{padding:14px;border-top:1px solid #26334a;display:flex;gap:9px;background:#0d1421}.composer textarea{flex:1;resize:none;max-height:120px;min-height:48px;border:1px solid #34445f;border-radius:14px;background:#111c2d;color:#fff;padding:13px;font:14px Tahoma;outline:none}.composer textarea:focus{border-color:#7c69ed}.send{width:52px;border:0;border-radius:14px;background:linear-gradient(135deg,#7960ef,#299dbb);color:white;font-size:20px}.send:disabled{opacity:.5}.foot{text-align:center;color:#71829f;font-size:10px;padding:0 10px 10px}.typing{color:#91a5c4;font-size:12px;padding:0 20px 10px}@media(max-width:520px){body{padding:0}.app{height:100dvh;min-height:0;border-radius:0;border:0}.messages{padding:15px}.bubble{max-width:94%}}
</style></head>
<body><main class="app">
<header class="top"><div class="logo">N</div><div><div class="brand">NOVA</div><div class="sub">دستیار هوشمند شخصی</div></div><div class="online"><span class="dot"></span> آنلاین</div></header>
<section class="messages" id="messages"><div class="welcome" id="welcome"><strong>سلام، من NOVA هستم</strong>هر چیزی می‌خواهی بپرس؛ از همین‌جا شروع کنیم.</div></section>
<div class="typing" id="typing" hidden>نووا در حال فکر کردن است...</div>
<form class="composer" id="form"><textarea id="input" rows="1" maxlength="1600" placeholder="پیامت را بنویس..." required></textarea><button class="send" id="send" aria-label="ارسال">➤</button></form>
<div class="foot">نسخه آزمایشی • سهمیه رایگان روزانه ممکن است محدود باشد</div>
</main>
<script>
const messagesEl=document.getElementById('messages'),input=document.getElementById('input'),form=document.getElementById('form'),send=document.getElementById('send'),typing=document.getElementById('typing');
const history=[];
function addBubble(role,text){const welcome=document.getElementById('welcome');if(welcome)welcome.remove();const el=document.createElement('div');el.className='bubble '+role;el.textContent=text;messagesEl.appendChild(el);messagesEl.scrollTop=messagesEl.scrollHeight;return el;}
form.addEventListener('submit',async e=>{e.preventDefault();const text=input.value.trim();if(!text||send.disabled)return;input.value='';history.push({role:'user',content:text});addBubble('user',text);send.disabled=true;typing.hidden=false;
try{const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:history.slice(-12)})});const data=await r.json();if(!r.ok)throw new Error(data.error||'خطای نامشخص');history.push({role:'assistant',content:data.answer});addBubble('assistant',data.answer);}
catch(err){addBubble('assistant','خطا: '+err.message+'\\nلطفاً کمی بعد دوباره تلاش کن.');history.pop();}
finally{typing.hidden=true;send.disabled=false;input.focus();}
});
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();form.requestSubmit();}});
</script></body></html>`;
    return new Response(html, {
      headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "no-store" }
    });
  }
};
