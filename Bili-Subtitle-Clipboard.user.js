// ==UserScript==
// @name         Bili Subtitle → Clipboard
// @match        https://www.bilibili.com/video/*
// @grant        GM_setClipboard
// @grant        GM_xmlhttpRequest
// @connect      aisubtitle.hdslb.com
// @connect      subtitle.bilibili.com
// @run-at       document-idle
// ==/UserScript==

(function () {
  const fmt = (s) => {
    s = Math.floor(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    const mm = String(m).padStart(2, '0'), ss = String(x).padStart(2, '0');
    return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  };

  // 同源 B 站 API:普通 fetch 即可
  const j = async (url) => (await fetch(url, { credentials: 'include' })).json();

  // 跨域的字幕 CDN:走 GM_xmlhttpRequest 绕过 CORS
  const gmJson = (url) => new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url,
      headers: { Referer: 'https://www.bilibili.com/' },
      anonymous: true, // 不带 cookie,auth_key 已在 URL 里
      onload: (r) => {
        if (r.status !== 200) return reject(new Error('字幕请求 HTTP ' + r.status));
        try { resolve(JSON.parse(r.responseText)); }
        catch (e) { reject(new Error('字幕不是合法 JSON')); }
      },
      onerror: () => reject(new Error('字幕请求失败(检查 @connect)')),
      ontimeout: () => reject(new Error('字幕请求超时')),
    });
  });

  const abs = (u) => (u.startsWith('//') ? 'https:' + u : u);

  async function getSubtitleText() {
    const bvid = location.pathname.match(/BV\w+/)?.[0];
    const p = +new URLSearchParams(location.search).get('p') || 1;

    const view = await j(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`);
    const cid = view.data.pages[p - 1].cid;
    const title = view.data.title;

    let pl = await j(`https://api.bilibili.com/x/player/wbi/v2?bvid=${bvid}&cid=${cid}`);
    const list = pl.data?.subtitle?.subtitles || [];
    if (!list.length) throw new Error('没有字幕(未登录 / 视频无 AI 字幕)');

    const pick = list.find((s) => s.lan.includes('zh')) || list[0];

    let sub;
    try {
      sub = await gmJson(abs(pick.subtitle_url));
    } catch (e) {
      if (!pick.subtitle_url_v2) throw e;
      sub = await gmJson(abs(pick.subtitle_url_v2)); // 备用
    }

    const lines = sub.body.map((b) => `[${fmt(b.from)}] ${b.content}`).join('\n');
    return `视频标题:${title}\n链接:https://www.bilibili.com/video/${bvid}${p > 1 ? '?p=' + p : ''}\n字幕语言:${pick.lan_doc}\n\n${lines}`;
  }

  const btn = document.createElement('button');
  btn.textContent = '复制字幕';
  Object.assign(btn.style, {
    position: 'fixed', right: '16px', bottom: '80px', zIndex: 99999,
    padding: '8px 12px', cursor: 'pointer',
  });
  btn.onclick = async () => {
    btn.textContent = '获取中…';
    try {
      GM_setClipboard(await getSubtitleText());
      btn.textContent = '已复制 ✓';
    } catch (e) {
      console.error(e);
      btn.textContent = '失败:' + e.message;
    }
    setTimeout(() => (btn.textContent = '复制字幕'), 2500);
  };
  document.body.appendChild(btn);
})();
