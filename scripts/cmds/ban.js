module.exports = {
  config: {
    name: "ban",
    version: "5.0.0",
    author: "Ayan & Gemini",
    countDown: 0,
    role: 1, // Group Admin + Bot Admin + Owner সবাই ব্যবহার করতে পারবে
    shortDescription: {
      en: "Ban/Unban user & auto kick after 3 bans",
      bn: "মেনশন বা রিপ্লাই দিয়ে ইউজারকে ব্যান করুন (৩ বারে অটো কিক)"
    },
    category: "system",
    guide: {
      en: "{pn} @mention [reason]\n{pn} (reply) [reason]\n{pn} unban @mention | reply"
    }
  },

  onStart: async function ({ api, event, usersData, threadsData, args }) {
    const { threadID, messageID, mentions, messageReply, senderID, isGroup } = event;
    const botID = String(api.getCurrentUserID());
    const adminBotList = (global.GoatBot?.config?.adminBot || []).map(String);

    // পারমিশন চেক (Group Admin + Bot Admin + Owner)
    let isGroupAdmin = false;
    let threadInfo = null;
    if (isGroup) {
      try {
        threadInfo = await api.getThreadInfo(threadID);
        isGroupAdmin = (threadInfo?.adminIDs || []).some(
          (a) => String(a.id) === String(senderID)
        );
      } catch (_) {}
    }

    const isBotAdminOrOwner = adminBotList.includes(String(senderID));
    if (!isBotAdminOrOwner && !isGroupAdmin) {
      return api.sendMessage(
        "❌ এই কমান্ডটি শুধুমাত্র Group Admin, Bot Admin অথবা Owner ব্যবহার করতে পারবে!",
        threadID,
        messageID
      );
    }

    const isUnban = args[0]?.toLowerCase() === "unban";
    const workingArgs = isUnban ? args.slice(1) : [...args];

    // ১. টার্গেট ইউজার আইডি খুঁজে বের করা (Mention / Reply / UID)
    let targetID = null;
    if (Object.keys(mentions || {}).length > 0) {
      targetID = String(Object.keys(mentions)[0]);
    } else if (messageReply?.senderID) {
      targetID = String(messageReply.senderID);
    } else if (workingArgs[0] && /^\d+$/.test(workingArgs[0])) {
      targetID = String(workingArgs[0]);
      workingArgs.shift();
    } else {
      return api.sendMessage(
        `❌ কাকে ${isUnban ? "unban" : "ban"} করবেন? মেনশন দিন, মেসেজে রিপ্লাই করুন অথবা UID দিন!`,
        threadID,
        messageID
      );
    }

    // ===== UNBAN SYSTEM =====
    if (isUnban) {
      if (!isBotAdminOrOwner && !isGroupAdmin) {
        return api.sendMessage("❌ শুধুমাত্র Admin আনব্যান করতে পারবে!", threadID, messageID);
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
          `✅ Successfully UNBANNED!\n\n👤 Name: ${name}\n🆔 UID: ${targetID}\n🔓 এখন থেকে সে বটের কমান্ড ব্যবহার করতে পারবে।`,
          threadID,
          messageID
        );
      } catch (err) {
        return api.sendMessage(`❌ Error: ${err.message}`, threadID, messageID);
      }
    }

    // ===== ANTI-BAN PROTECTION (BOT OWNER & BOT ADMIN) =====
    if (adminBotList.includes(targetID)) {
      return api.sendMessage(
        "তোর বাপের বট নাকি রে? যার বট তারেই ব্যান করতে চাস বাহ 🤬‼️",
        threadID,
        messageID
      );
    }

    // বট নিজেকে ব্যান করবে না
    if (targetID === botID) {
      return api.sendMessage("❌ আমি নিজেকে ব্যান করতে পারব না!", threadID, messageID);
    }

    // নিজেকে নিজে ব্যান করা আটকানো
    if (targetID === String(senderID)) {
      return api.sendMessage("❌ আপনি নিজেকে ব্যান করতে পারবেন না!", threadID, messageID);
    }

    try {
      // ২. ইউজার ডাটা আনা বা তৈরি করা
      let userData = await usersData.get(targetID);
      if (!userData) {
        userData = await usersData.create(targetID);
      }
      const name = userData?.name || "User";

      // Reason থেকে মেনশন নাম বাদ দেওয়া
      let reason = workingArgs.join(" ").trim();
      if (mentions?.[targetID]) {
        reason = reason.replace(mentions[targetID], "").trim();
      }
      if (!reason) reason = "Manual BAN by admin";

      const dateStr = new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" });
      const prevBanCount = Number(userData?.data?.banCount || 0);
      const newBanCount = prevBanCount + 1;

      const banData = {
        status: true,
        reason,
        date: dateStr
      };

      // ৩. GoatBot স্ট্যান্ডার্ড ফরম্যাটে ব্যান সেভ (যাতে বটের কোনো কমান্ডই কাজ না করে)
      await usersData.set(targetID, {
        banned: banData,
        data: {
          ...(userData.data || {}),
          banCount: newBanCount,
          banInfo: {
            banned: true,
            reason,
            date: dateStr,
            bannedBy: senderID,
            banCount: newBanCount
          }
        }
      });

      // ৪. ৩ বার ব্যান হলে ও বট গ্রুপ এডমিন থাকলে অটো কিক
      let kickStatusText = "";
      if (newBanCount >= 3 && isGroup) {
        if (!threadInfo) {
          try {
            threadInfo = await api.getThreadInfo(threadID);
          } catch (_) {}
        }

        const isBotGroupAdmin = (threadInfo?.adminIDs || []).some(
          (a) => String(a.id) === botID
        );
        const isTargetInGroup = (threadInfo?.participantIDs || [])
          .map(String)
          .includes(targetID);

        if (isBotGroupAdmin && isTargetInGroup) {
          await new Promise((resolve) => {
            api.removeUserFromGroup(targetID, threadID, (err) => {
              if (err) {
                kickStatusText = `\n⚠️ ৩ বার ব্যান হয়েছে, কিন্তু কিক করা যায়নি (${err.error || err.message || "Error"})`;
              } else {
                kickStatusText = `\n👢 ৩ বার ব্যান হওয়ায় ইউজারকে গ্রুপ থেকে অটো কিক করা হয়েছে!`;
              }
              resolve();
            });
          });
        } else if (!isBotGroupAdmin) {
          kickStatusText = `\n⚠️ ৩ বার ব্যান পূর্ণ হয়েছে! কিন্তু বট গ্রুপ এডমিন না থাকায় কিক করা যায়নি।`;
        }
      }

      // ৫. Bot Admin-দের নোটিফিকেশন পাঠানো
      for (const adminID of adminBotList) {
        if (String(adminID) === String(senderID)) continue;
        api.sendMessage(
          `=== BAN Notification ===\n👤 Name: ${name}\n🆔 UID: ${targetID}\n🚫 Status: BANNED (${newBanCount}/3)\n📅 Time: ${dateStr}\n📝 Reason: ${reason}${kickStatusText}`,
          adminID,
          () => {}
        );
      }

      // ৬. সাকসেস মেসেজ
      return api.sendMessage(
        `✅ Successfully BANNED!\n\n🔰 Name: ${name}\n🆔 UID: ${targetID}\n🔢 Total Bans: ${newBanCount}/3\n📝 Reason: ${reason}\n🔒 Unban না করা পর্যন্ত সে বটের কোনো কমান্ড ব্যবহার করতে পারবে না।${kickStatusText}`,
        threadID,
        messageID
      );
    } catch (err) {
      console.error("ban command error:", err);
      return api.sendMessage(`❌ Error: ${err.message}`, threadID, messageID);
    }
  }
};