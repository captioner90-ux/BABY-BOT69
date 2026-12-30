module.exports = {
  config: {
    name: "sendmeseg",
    aliases: ["sendmsg", "dm"],
    version: "1.1.0",
    author: "Shaon Ahmed",
    countDown: 5,
    role: 2, // শুধুমাত্র Bot Admin / Owner ব্যবহার করতে পারবে
    shortDescription: "Send DM to a user by UID",
    description: "Send a private inbox message to any user using their UID, mention, or reply",
    category: "admin",
    guide: {
      en: "{pn} <UID> <message>\n{pn} @mention <message>\nOr reply to a user's message with {pn} <message>"
    }
  },

  onStart: async function ({ api, event, args, usersData }) {
    const { threadID, messageID, mentions, messageReply } = event;
    const botID = String(api.getCurrentUserID());

    let targetUID = null;
    let msgText = "";

    // ১. UID, Mention অথবা Reply থেকে টার্গেট ইউজার ও মেসেজ বের করা
    if (args[0] && /^\d+$/.test(args[0])) {
      targetUID = String(args[0]);
      msgText = args.slice(1).join(" ").trim();
    } else if (Object.keys(mentions || {}).length > 0) {
      targetUID = String(Object.keys(mentions)[0]);
      const mentionTag = mentions[targetUID];
      msgText = args.join(" ").replace(mentionTag, "").trim();
    } else if (messageReply?.senderID) {
      targetUID = String(messageReply.senderID);
      msgText = args.join(" ").trim();
    }

    if (!targetUID || !msgText) {
      return api.sendMessage(
        "❌ সঠিক ফরম্যাটে লিখুন:\n• sendmeseg <UID> <message>\n• sendmeseg @mention <message>\n• অথবা কারো মেসেজে রিপ্লাই দিয়ে sendmeseg <message>",
        threadID,
        messageID
      );
    }

    if (targetUID === botID) {
      return api.sendMessage("❌ বট নিজের ইনবক্সে মেসেজ পাঠাতে পারবে না!", threadID, messageID);
    }

    // ২. Callback + Promise সেফ সেন্ডার (যাতে সরাসরি ইউজারের ইনবক্সে যায়)
    const sendDM = () =>
      new Promise((resolve, reject) => {
        let settled = false;
        const cb = (err, info) => {
          if (settled) return;
          settled = true;
          if (err) reject(err);
          else resolve(info);
        };
        try {
          const ret = api.sendMessage(msgText, targetUID, cb);
          if (ret && typeof ret.then === "function") {
            ret
              .then((info) => {
                if (!settled) {
                  settled = true;
                  resolve(info);
                }
              })
              .catch((err) => {
                if (!settled) {
                  settled = true;
                  reject(err);
                }
              });
          }
        } catch (err) {
          if (!settled) {
            settled = true;
            reject(err);
          }
        }
      });

    try {
      await sendDM();
      const targetName = (await usersData?.getName?.(targetUID).catch(() => null)) || "User";

      return api.sendMessage(
        `✅ ইউজারের ইনবক্সে মেসেজ পাঠানো হয়েছে!\n\n👤 Name: ${targetName}\n🆔 UID: ${targetUID}\n💬 Message: ${msgText}`,
        threadID,
        messageID
      );
    } catch (err) {
      console.error("sendmeseg error:", err);
      const errMsg = err?.error || err?.message || "Unknown error";
      return api.sendMessage(
        `❌ UID (${targetUID})-এর ইনবক্সে মেসেজ পাঠানো যায়নি!\nকারণ: ${errMsg}\n(UID ভুল হতে পারে অথবা ইউজার বটকে ব্লক/ইনবক্স বন্ধ করে রেখেছে)`,
        threadID,
        messageID
      );
    }
  }
};
