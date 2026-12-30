const EMOJI_SPAM_LIMIT = 6; // টানা ৬টি দ্রুত ইমোজি দিলে কিক (চাইলে 7 করতে পারো)
const MIN_SAFE_GAP_MS = 10 * 1000; // ১০ সেকেন্ড (এর বেশি গ্যাপ দিয়ে ইমোজি দিলে স্প্যাম ধরবে না)

// শুধু আসল Emoji চেনার Regex (সাধারণ টেক্সট বা 12345 সংখ্যাকে ইমোজি ধরবে না)
const EMOJI_ONLY_REGEX =
  /^(?:[\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic}(?:[\u{1F3FB}-\u{1F3FF}]|\uFE0F|\u200D\p{Extended_Pictographic})*|[0-9#*]\uFE0F?\u20E3|\s)+$/u;

// মেসেঞ্জারের ডিফল্ট Big Thumbs-Up (👍) স্টিকার আইডি
const THUMBS_UP_STICKER_IDS = new Set([
  "369239263222822",
  "369239343222814",
  "369239383222810"
]);

function isEmojiOnlyMessage(event) {
  const body = (event.body || "").trim();

  // টেক্সট বা বডি থাকলে চেক করবে শুধু ইমোজি কি না
  if (body.length > 0) {
    return EMOJI_ONLY_REGEX.test(body);
  }

  // মেসেঞ্জারের থাম্বস-আপ (👍) বাটন চেপে স্প্যাম করলে
  const firstAtt = event.attachments?.[0];
  if (firstAtt?.type === "sticker" && THUMBS_UP_STICKER_IDS.has(String(firstAtt.stickerID))) {
    return true;
  }

  return false;
}

module.exports = {
  config: {
    name: "spamkick",
    version: "2.0.0",
    role: 1, // Group Admin & Bot Admin
    author: "MahMUD",
    shortDescription: { en: "Auto kick emoji spammers in group chat" },
    description: { en: "Auto kick users who spam 6+ emojis rapidly (<10s gap)" },
    category: "box chat",
    guide: { en: "{pn} on | {pn} off | {pn} status" }
  },

  onChat: async function ({ api, event, usersData, threadsData }) {
    if (!event.isGroup) return;

    const { senderID, threadID } = event;
    const botID = String(api.getCurrentUserID());
    if (String(senderID) === botID) return;

    // শুধুমাত্র Emoji-only মেসেজ হলেই এগোবে, টেক্সট হলে ইগনোর করবে
    if (!isEmojiOnlyMessage(event)) return;

    if (!global.antispam) global.antispam = new Map();

    // মেমোরি বা ডাটাবেস থেকে ওই গ্রুপে spamkick চালু আছে কি না চেক করা
    let threadState = global.antispam.get(threadID);
    if (!threadState) {
      let enabled = false;
      try {
        const tData = await threadsData.get(threadID);
        enabled = Boolean(tData?.data?.emojiSpamKick);
      } catch (_) {}

      threadState = { enabled, users: {} };
      global.antispam.set(threadID, threadState);
    }

    // বন্ধ (off) থাকলে কোনো অ্যাকশন নেবে না
    if (!threadState.enabled) return;

    // Bot Owner / Bot Admin-কে অটো-কিক থেকে সুরক্ষা
    const adminBot = (global.GoatBot?.config?.adminBot || []).map(String);
    if (adminBot.includes(String(senderID))) return;

    const now = Date.now();
    const userTracker = threadState.users[senderID];

    if (!userTracker) {
      threadState.users[senderID] = { count: 1, lastTime: now };
      return;
    }

    const gap = now - userTracker.lastTime;

    // কমপক্ষে ১০ সেকেন্ড পরপর ইমোজি দিলে স্প্যাম কাউন্টার রিসেট হয়ে ১ থেকে শুরু হবে
    if (gap >= MIN_SAFE_GAP_MS) {
      threadState.users[senderID] = { count: 1, lastTime: now };
      return;
    }

    // ১০ সেকেন্ডের কম গ্যাপে টানা ইমোজি দিলে কাউন্ট বাড়বে
    userTracker.count += 1;
    userTracker.lastTime = now;

    if (userTracker.count >= EMOJI_SPAM_LIMIT) {
      const triggeredCount = userTracker.count;
      // ডাবল কিক আটকাতে সাথে সাথে কাউন্টার রিসেট
      delete threadState.users[senderID];

      try {
        const threadInfo = await api.getThreadInfo(threadID);
        const adminIDs = (threadInfo?.adminIDs || []).map((a) => String(a.id));

        // বট গ্রুপ এডমিন না হলে বা টার্গেট নিজেই গ্রুপ এডমিন হলে কিক দেওয়া যাবে না
        if (!adminIDs.includes(botID)) return;
        if (adminIDs.includes(String(senderID))) return;

        api.removeUserFromGroup(senderID, threadID, async (err) => {
          if (err) {
            console.error("spamkick remove error:", err);
            return;
          }
          const name = (await usersData.getName(senderID).catch(() => null)) || "User";
          api.sendMessage(
            `🚫 ${name} has been kicked for spamming ${triggeredCount} emojis continuously!\n🆔 UID: ${senderID}`,
            threadID
          );
        });
      } catch (err) {
        console.error("spamkick error:", err?.message || err);
      }
    }
  },

  onStart: async function ({ api, event, args, threadsData }) {
    const { threadID, messageID, isGroup } = event;
    if (!isGroup) {
      return api.sendMessage("❌ This command can only be used in group chats.", threadID, messageID);
    }

    if (!global.antispam) global.antispam = new Map();
    const action = args[0]?.toLowerCase();

    if (action === "on") {
      try {
        const tData = await threadsData.get(threadID);
        await threadsData.set(threadID, {
          data: { ...(tData?.data || {}), emojiSpamKick: true }
        });
      } catch (_) {}

      global.antispam.set(threadID, { enabled: true, users: {} });
      return api.sendMessage(
        `✅ | Emoji Spam Kick has been turned ON for this group.\n📌 Rule: ${EMOJI_SPAM_LIMIT} consecutive emojis (<10s gap) = Auto Kick.`,
        threadID,
        messageID
      );
    }

    if (action === "off") {
      try {
        const tData = await threadsData.get(threadID);
        await threadsData.set(threadID, {
          data: { ...(tData?.data || {}), emojiSpamKick: false }
        });
      } catch (_) {}

      global.antispam.set(threadID, { enabled: false, users: {} });
      return api.sendMessage(
        "❎ | Emoji Spam Kick has been turned OFF for this group.",
        threadID,
        messageID
      );
    }

    if (action === "status") {
      let enabled = global.antispam.get(threadID)?.enabled;
      if (enabled === undefined) {
        const tData = await threadsData.get(threadID).catch(() => null);
        enabled = Boolean(tData?.data?.emojiSpamKick);
      }
      return api.sendMessage(
        `ℹ️ | Emoji Spam Kick is currently ${enabled ? "ON ✅" : "OFF ❎"}\n• Limit: ${EMOJI_SPAM_LIMIT} emojis (<10s gap)`,
        threadID,
        messageID
      );
    }

    return api.sendMessage(
      "📌 Usage:\n• spamkick on — চালু করতে\n• spamkick off — বন্ধ করতে\n• spamkick status — অবস্থা দেখতে",
      threadID,
      messageID
    );
  }
};