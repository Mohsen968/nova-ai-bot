export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return Response.json({
        app: "NOVA",
        status: "online",
        timestamp: new Date().toISOString()
      }, {
        headers: { "Cache-Control": "no-store" }
      });
    }

    if (url.pathname !== "/" && url.pathname !== "/index.html") {
      return new Response("Not found", { status: 404 });
    }

    const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#090d18">
<title>NOVA | دستیار شخصی</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(circle at 50% 0,#182544 0,#090d18 55%);color:#eef3ff;font-family:Tahoma,Arial,sans-serif;display:grid;place-items:center;padding:22px}.panel{width:min(100%,560px);background:#111827cc;border:1px solid #293650;border-radius:24px;padding:28px;box-shadow:0 24px 80px #0007}.logo{width:58px;height:58px;border-radius:18px;background:linear-gradient(135deg,#7c5cff,#28c6d8);display:grid;place-items:center;font-size:27px;font-weight:bold;margin-bottom:20px}.tag{color:#8ea4c8;font-size:13px}.title{font-size:30px;margin:8px 0}.desc{color:#aab8d0;line-height:2}.status{display:flex;align-items:center;gap:10px;margin-top:24px;padding:14px;border-radius:14px;background:#0b1220;border:1px solid #26344c}.dot{width:9px;height:9px;border-radius:50%;background:#39d98a;box-shadow:0 0 12px #39d98a}.small{color:#93a5c1;font-size:12px;margin-top:18px}button{border:0;border-radius:12px;padding:11px 16px;background:#263a60;color:#fff;font-size:14px;margin-top:18px;cursor:pointer}
</style>
</head>
<body><main class="panel">
<div class="logo">N</div><div class="tag">PERSONAL AI AGENT</div>
<h1 class="title">سلام، من NOVA هستم</h1>
<p class="desc">هسته اولیه دستیار شخصی تو با موفقیت اجرا شده است. در مراحل بعدی قابلیت‌های هوشمند، حافظه و اتصال ابزارها را اضافه می‌کنیم.</p>
<div class="status"><span class="dot"></span><span id="state">در حال بررسی وضعیت...</span></div>
<button onclick="check()">بررسی دوباره</button>
<div class="small">NOVA • نسخه اولیه</div>
</main>
<script>
async function check(){const s=document.getElementById('state');s.textContent='در حال بررسی...';try{const r=await fetch('/api/health',{cache:'no-store'});const d=await r.json();s.textContent=d.status==='online'?'هسته NOVA فعال است':'وضعیت نامشخص';}catch(e){s.textContent='ارتباط برقرار نشد';}}
check();
</script></body></html>`;
    return new Response(html, {
      headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "no-store" }
    });
  }
};