export const CSS = `
@font-face{font-family:'Archivo Narrow';src:url(/archivo-narrow-700.woff2) format('woff2');font-weight:700;font-display:swap}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:#111820;color:#f0f3f5;font:16px/1.55 'Open Sans',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
a{color:inherit;text-underline-offset:3px}
a:focus-visible{outline:3px solid #ecd06a;outline-offset:2px}
h1,h2,h3,.logo{font-family:'Archivo Narrow','Arial Narrow',Arial,sans-serif;font-weight:700;line-height:1.15;text-wrap:balance}
h1{font-size:clamp(30px,6vw,44px);margin:0}
h2{font-size:25px;margin:38px 0 12px}
h3{font-size:20px;margin:0}
p{margin:8px 0;max-width:70ch;overflow-wrap:anywhere}
img{display:block;max-width:100%;background:#0b0f14}
.pre{white-space:pre-wrap}
.top{background:#0b0f14;border-bottom:1px solid #1e2730}
.top div{max-width:1140px;margin:0 auto;padding:0 20px;display:flex;flex-wrap:wrap;align-items:center;column-gap:20px;min-height:54px}
.logo{display:flex;align-items:center;gap:10px;font-size:22px;text-decoration:none;padding:10px 0;margin-right:auto}
.top nav{display:flex;gap:18px}
.top nav a{text-decoration:none;padding:12px 0;color:#d5dde3}
.top nav a:hover{color:#73d4c8}
main{width:100%;max-width:1140px;margin:0 auto;padding:22px 20px 56px;flex:1}
.crumbs{margin:0 0 18px;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:2px 8px;align-items:baseline;color:#a9b5bf;font-size:14px}
.crumbs li+li:before{content:"/";margin-right:8px;color:#5d6b77}
.crumbs a{display:inline-block;padding:4px 0}
.lead{font-size:18px;color:#d5dde3;margin:10px 0 0}
.muted{color:#a9b5bf;font-size:14px}
.gold{color:#ecd06a}
.gap{margin-top:22px}
.rolls{margin:10px 0;padding-left:22px}
.rolls li{padding:4px 0}
.rolls .muted{display:block}
.shotbig{width:100%;aspect-ratio:16/7;object-fit:cover;margin:18px 0 0}
dl.stats{display:block;margin:0;max-width:420px}
.stats div{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #1e2730}
.stats dt{color:#a9b5bf}
.stats dd{margin:0;font-weight:700}
.go{display:inline-block;background:#73d4c8;color:#0b0f14;font-weight:700;text-decoration:none;padding:12px 22px}
.go:hover{background:#a5e6dd}
.actions{display:flex;flex-wrap:wrap;gap:12px;margin:20px 0 0}
.tags,.list,.chips{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.tags li{background:#0b0f14;padding:2px 9px;font-size:14px}
.chips li>*{display:flex;align-items:center;gap:9px;background:#1e2730;padding:8px 13px;min-height:44px}
.chips a{text-decoration:none}
.chips a:hover{background:#2a3540}
.chips img{width:28px;height:28px}
.chips small{color:#a9b5bf;font-size:14px}
.grid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:14px}
.card{background:#1e2730;display:flex;flex-direction:column;position:relative;min-width:0}
.card:hover{background:#25303a}
.card .shot{height:auto;aspect-ratio:16/8;object-fit:cover;width:100%}
.card .in{padding:14px 16px 16px;display:flex;flex-direction:column;gap:6px;flex:1}
.card h3 a{text-decoration:none}
.card h3 a:after{content:"";position:absolute;inset:0}
.card p{margin:0}
.item{background:#1e2730;border-top:3px solid #73d4c8;padding:13px;display:flex;gap:13px;min-width:0}
.item.exotic{border-top-color:#ecd06a}
.item img{width:56px;height:56px;flex:none}
.item ul{list-style:none;margin:5px 0 0;padding:0;font-size:15px}
.item p{margin:0}.item dl+p{margin-top:12px}
.head{display:flex;gap:20px;align-items:center}
.head img{width:84px;height:84px;flex:none}
.wide{height:auto;width:100%;max-width:720px;aspect-ratio:16/9;object-fit:cover;margin:22px 0 0}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:0 36px}
.two h2{margin-bottom:6px}.two h3{margin-top:14px}
dl{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:8px 0 0;font-size:15px}
dt{color:#a9b5bf}dd{margin:0;overflow-wrap:anywhere}
ol{padding-left:22px;margin:8px 0}
footer{background:#0b0f14;color:#a9b5bf;font-size:14px}
footer div{max-width:1140px;margin:0 auto;padding:20px}
footer a{margin-right:18px;display:inline-block;padding:6px 0}
@media(max-width:560px){.top div{padding:0 16px}main{padding:16px 16px 44px}.logo{padding-bottom:2px;width:100%}.go{flex:1;text-align:center}.head img{width:64px;height:64px}}
`;

export const LOGO =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="28" height="28" aria-hidden="true"><path fill="#e9eef2" d="M24 2 46 24 24 46 2 24z"/><path fill="#0b0f14" d="M24 10 38 24 24 38 10 24z"/><path fill="#73d5ca" d="M24 17l7 7-7 7-7-7z"/></svg>';
