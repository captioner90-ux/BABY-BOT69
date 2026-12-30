module.exports = {
  config: {
    name: "unban",
    version: "1.0.0",
    author: "Ayan & Gemini",
    countDown: 0,
    role: 1,
    shortDescription: { en: "Unban a user", bn: "ব্যান করা ইউজারকে আনব্যান করুন" },
    category: "system",
    guide: { en: "{pn} @mention | reply | uid" }
  },

  onStart: async function ({ api, event, usersData, args }) {
    const { threadID, messageID, mentions, messageReply, senderID, isGroup } = event;
    const adminBotList = (global.GoatBot?.config?.adminBot || []).map(String);

    let isGroupAdmin = false;
    if (isGroup) {
      try {
        const threadInfo = await api.getThreadInfo(threadID);
        isGroupAdmin = (threadInfo?.adminIDs || []).some(
          (a) => String(a.id) === String(senderID)
        );
      } catch (_) {}
    }

    if (!adminBotList.includes(String(senderID)) && !isGroupAdmin) {
      return api.sendMessage("❌ শুধুমাত্র Admin আনব্যান করতে পারবে!", threadID, messageID);
    }

    let targetID = null;
    if (Object.keys(mentions || {}).length > 0) {
      targetID = String(Object.keys(mentions)[0]);
    } else if (messageReply?.senderID) {
      targetID = String(messageReply.senderID);
    } else if (args[0] && /^\d+$/.test(args[0])) {
      targetID = String(args[0]);
    } else {
      return api.sendMessage("❌ কাকে unban করবেন? মেনশন, রিপ্লাই বা UID দিন!", threadID, messageID);
    }

    try {
      let userData = await usersData.get(targetID);
      if (!userData) userData = await usersData.create(targetID);
      const name = userData?.name || "User";

      await usersData.set(targetID, {
        banned: { status: false, reason: null, date: null },
        data: {
          ...(userData.data || {}),
          banInfo: { banned: false, unbannedBy: senderID, unbanDate: new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" }) }
        }
      });

      return api.sendMessage(
        `✅ Successfully UNBANNED!\n\n👤 Name: ${name}\n🆔 UID: ${targetID}`,
        threadID,
        messageID
      );
    } catch (err) {
      return api.sendMessage(`❌ Error: ${err.message}`, threadID, messageID);
    }
  }
};