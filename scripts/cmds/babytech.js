const axios = require("axios");

// rX Api Author rX Abdullah
const GITHUB_API_URL = "https://raw.githubusercontent.com/rummmmna21/rx-api/main/baseApiUrl.json";
let mentionApiUrl = "";
let lastFetchTime = 0;
const CACHE_DURATION = 10 * 60 * 1000; // 10 minutes cache

// ===== Fetch mentionapi URL from GitHub (with cache) =====
async function fetchMentionAPI() {
  const now = Date.now();
  if (mentionApiUrl && now - lastFetchTime < CACHE_DURATION) {
    return mentionApiUrl;
  }
  try {
    const res = await axios.get(GITHUB_API_URL, { timeout: 10000 });
    const url = (res.data?.mentionapi || "").trim().replace(/\/+$/, "");
    if (url) {
      mentionApiUrl = url;
      lastFetchTime = now;
    }
  } catch (err) {
    console.error("❌ Could not fetch mentionapi URL:", err.message);
  }
  return mentionApiUrl;
}

module.exports = {
  config: {
    name: "babyteach",
    aliases: ["teach", "delteach"],
    version: "7.1.0",
    author: "rX Abdullah & Gemini",
    countDown: 0,
    role: 0,
    shortDescription: { en: "Teach, reply & delete system via mentionapi" },
    longDescription: { en: "Dynamic teaching system using external API with multiple replies support." },
    category: "noprefix",
    guide: {
      en: "{p}teach <trigger> - <reply>\n{p}delteach <trigger>\n{p}teach list\n{p}teach msg <trigger>"
    }
  },

  // ===== Reply system (onChat for No Prefix triggers) =====
  onChat: async function ({ api, event, usersData }) {
    if (!event.body || event.senderID == api.getCurrentUserID()) return;

    const prefix = global.utils?.getPrefix
      ? global.utils.getPrefix(event.threadID)
      : (global.GoatBot?.config?.prefix || "!");

    const text = event.body.trim();
    if (!text || text.startsWith(prefix) || text.startsWith("!") || text.startsWith("/")) return;

    const apiUrl = await fetchMentionAPI();
    if (!apiUrl) return;

    try {
      const res = await axios.get(`${apiUrl}/reply/${encodeURIComponent(text)}`, { timeout: 10000 });
      const rawReply = res.data?.reply;
      const replies = (Array.isArray(rawReply) ? rawReply : rawReply ? [rawReply] : [])
        .filter((r) => typeof r === "string" && r.trim().length > 0);

      if (replies.length > 0) {
        const name = (await usersData.getName(event.senderID).catch(() => null)) || "User";
        const randomReply = replies[Math.floor(Math.random() * replies.length)];

        const messageBody = `@${name} ${randomReply}`;
        return api.sendMessage(
          {
            body: messageBody,
            mentions: [{ tag: `@${name}`, id: event.senderID }]
          },
          event.threadID,
          event.messageID
        );
      }
    } catch (_) {}
  },

  // ===== Teach / Delete / List commands (onStart) =====
  onStart: async function ({ api, event, args }) {
    const { threadID, messageID, body } = event;
    const content = args.join(" ").trim();
    const prefix = global.utils?.getPrefix
      ? global.utils.getPrefix(threadID)
      : (global.GoatBot?.config?.prefix || "!");

    const apiUrl = await fetchMentionAPI();
    if (!apiUrl) {
      return api.sendMessage("❌ mentionapi not available at the moment.", threadID, messageID);
    }

    const firstToken = (body || "").trim().split(/\s+/)[0].toLowerCase();
    const isDelTeachCmd = firstToken.endsWith("delteach");

    // --- !delteach Command Handler (অথবা !teach del <trigger>) ---
    if (isDelTeachCmd || (["del", "delete"].includes(args[0]?.toLowerCase()) && args[1] && !content.includes(" - "))) {
      const triggerToDelete = isDelTeachCmd ? content : args.slice(1).join(" ").trim();
      if (!triggerToDelete) {
        return api.sendMessage(`❌ Format: ${prefix}delteach <trigger>`, threadID, messageID);
      }
      try {
        const res = await axios.delete(`${apiUrl}/delete/${encodeURIComponent(triggerToDelete)}`, { timeout: 10000 });
        return api.sendMessage(res.data?.message || `🗑 Deleted: "${triggerToDelete}"`, threadID, messageID);
      } catch (err) {
        return api.sendMessage(`❌ API error: ${err.response?.data?.message || err.message}`, threadID, messageID);
      }
    }

    // --- !teach / !babyteach Command Handler ---
    if (!content) {
      return api.sendMessage(
        `📌 Usage:\n• ${prefix}teach <trigger> - <reply>\n• ${prefix}delteach <trigger>\n• ${prefix}teach list\n• ${prefix}teach msg <trigger>`,
        threadID,
        messageID
      );
    }

    const subCmd = args[0]?.toLowerCase();

    // Case: list
    if (subCmd === "list") {
      try {
        const res = await axios.get(`${apiUrl}/list`, { timeout: 15000 });
        const triggers = res.data?.triggers;
        if (Array.isArray(triggers) && triggers.length > 0) {
          const lines = triggers.map(
            (t, i) => `${i + 1}. ${t.trigger} (${Array.isArray(t.replies) ? t.replies.length : 0} replies)`
          );
          const fullMsg = `📚 Trigger List (${triggers.length}):\n${lines.join("\n")}`;

          // মেসেজ খুব বড় হলে ২০০০ ক্যারেক্টারের ভেতর সীমাবদ্ধ রাখা
          if (fullMsg.length > 3500) {
            return api.sendMessage(fullMsg.slice(0, 3500) + "\n\n... (list truncated)", threadID, messageID);
          }
          return api.sendMessage(fullMsg, threadID, messageID);
        }
        return api.sendMessage("⚠️ No triggers found in database.", threadID, messageID);
      } catch (err) {
        return api.sendMessage(`❌ API error: ${err.message}`, threadID, messageID);
      }
    }

    // Case: msg <trigger>
    if (subCmd === "msg") {
      const trigger = args.slice(1).join(" ").trim();
      if (!trigger) {
        return api.sendMessage(`❌ Format: ${prefix}teach msg <trigger>`, threadID, messageID);
      }
      try {
        const res = await axios.get(`${apiUrl}/replies/${encodeURIComponent(trigger)}`, { timeout: 10000 });
        if (res.data?.replies?.length) {
          const msgList = res.data.replies.map((r, i) => `${i + 1}. ${r}`).join("\n");
          return api.sendMessage(`📝 Replies for "${trigger}":\n${msgList}`, threadID, messageID);
        }
        return api.sendMessage(`⚠️ No replies found for "${trigger}"`, threadID, messageID);
      } catch (err) {
        return api.sendMessage(`❌ API error: ${err.message}`, threadID, messageID);
      }
    }

    // Case: Normal teach <trigger> - <reply>
    const [rawTrigger, ...replyParts] = content.split(" - ");
    const trigger = rawTrigger?.trim();
    const reply = replyParts.join(" - ").trim();

    if (!trigger || !reply) {
      return api.sendMessage(`❌ Format: ${prefix}teach <trigger> - <reply>`, threadID, messageID);
    }

    try {
      const res = await axios.post(`${apiUrl}/teach`, { trigger, reply }, { timeout: 10000 });
      return api.sendMessage(res.data?.message || `✅ Saved: "${trigger}"`, threadID, messageID);
    } catch (err) {
      return api.sendMessage(`❌ API error: ${err.response?.data?.message || err.message}`, threadID, messageID);
    }
  }
};