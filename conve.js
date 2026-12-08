const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));
const fs = require('fs');

// =========在这里添加所有源，txt、m3u都支持=========
const SOURCE_LIST = [
  {
    url: "https://gh-proxy.com/https://raw.githubusercontent.com/xJEYDAin/iptv/main/output/all_merged.m3u"
  },
  {
    url: "https://cdn.jsdelivr.net/gh/alantang1977/iptv_api@master/output/live_ipv4.m3u"
  },
  {
    url: "https://gh-proxy.org/https://raw.githubusercontent.com/a2256569/tv/refs/heads/main/lnlt.txt"
  },
  {
    url: "https://cnb.cool/opend4/tv-and-iptv/-/git/raw/main/live.m3u"
  },
  {
    url: "https://gh-proxy.org/https://raw.githubusercontent.com/q1017673817/iptvz/refs/heads/main/%E7%BB%84%E6%92%AD_%E5%B9%BF%E8%A5%BF%E7%94%B5%E4%BF%A1.txt"
  }
];

const GLOBAL_TIMEOUT = 15000;
const adKeywords = ["广告", "购物", "付费", "商城", "游戏推广", "财经广告", "弹窗", "TG频道"];
const urlSet = new Set();

// 目标台，宽松匹配：CCTV1、CCTV4、CCTV5、CCTV5+、CCTV9、CCTV10、CCTV12、CCTV13
const allowKeys = [
  "CCTV1",
  "CCTV4",
  "CCTV5",
  "CCTV5+",
  "CCTV9",
  "CCTV10",
  "CCTV12",
  "CCTV13"
];

function pushChannel(name, url, group, totalOutput, ungroupedChannels, groupDone) {
  if (urlSet.has(url)) return;

  const isAd = adKeywords.some(word => name.includes(word) || group.includes(word));
  const invalidUrl = !url.startsWith("http");
  if (isAd || invalidUrl) return;

  // 清理符号空格，统一大写
  const cleanName = name.replace(/[\s\-\+]/g, "").toUpperCase();
  const pass = allowKeys.some(key => {
    const ck = key.replace(/[\s\-\+]/g, "").toUpperCase();
    return cleanName.includes(ck);
  });
  if (!pass) return;

  urlSet.add(url);

  if (group === "未分组") {
    ungroupedChannels.push(`${name},${url}\n`);
  } else {
    if (!groupDone.has(group)) {
      totalOutput.push(`${group},#genre#\n`);
      groupDone.add(group);
    }
    totalOutput.push(`${name},${url}\n`);
  }
}

async function run() {
  let totalOutput = [];
  let ungroupedChannels = [];
  const groupDone = new Set();

  for (const source of SOURCE_LIST) {
    const sourceUrl = source.url?.trim();
    if (!sourceUrl) continue;

    console.log(`\n=====正在读取源：${sourceUrl}=====`);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), GLOBAL_TIMEOUT);

      const res = await fetch(sourceUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0",
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "Pragma": "no-cache",
          "Expires": "0"
        },
        signal: controller.signal
      });
      clearTimeout(timer);

      if (!res.ok) {
        console.log(`❌访问失败，状态码:${res.status}`);
        continue;
      }
      const content = await res.text();
      console.log(`✅读取成功`);
      const lines = content.split(/\r?\n/);

      let nowGroup = "未分组";
      let channelName = "未知频道";

      for (const line of lines) {
        const rawLine = line.trim();
        if (!rawLine) continue;

        if (rawLine.startsWith("#EXTINF:")) {
          const gMatch = rawLine.match(/group-title="([^"]+)"/);
          if (gMatch) nowGroup = gMatch[1].trim();
          const nMatch = rawLine.match(/,(.*)$/);
          if (nMatch && nMatch[1].trim()) {
            channelName = nMatch[1].trim();
          } else {
            channelName = "未知频道";
          }
          continue;
        }

        if (rawLine.endsWith(",#genre#")) {
          nowGroup = rawLine.split(',')[0].trim();
          channelName = "未知频道";
          continue;
        }

        if (rawLine.includes(',') && !rawLine.startsWith("#")) {
          const parts = rawLine.split(',');
          const cName = parts[0].trim() || "未知频道";
          const cUrl = parts[1].trim();
          pushChannel(cName, cUrl, nowGroup, totalOutput, ungroupedChannels, groupDone);
          continue;
        }

        if (rawLine.startsWith("http")) {
          pushChannel(channelName, rawLine, nowGroup, totalOutput, ungroupedChannels, groupDone);
        }
      }
    } catch (err) {
      if (err.name === "AbortError") {
        console.error(`⏱️超时：${sourceUrl}`);
      } else {
        console.error(`❌读取出错：${sourceUrl}，${err.message}`);
      }
    }
  }

  let finalText = totalOutput.join("");
  finalText += ungroupedChannels.join("");

  fs.writeFileSync("./live.txt", finalText, "utf8");
  console.log(`\n✅完成！一共筛选出：${urlSet.size} 条`);
}

run();
