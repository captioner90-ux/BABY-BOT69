const axios = require("axios");
const fs = require("fs");
const path = require("path");
const os = require("os");

module.exports = {
  config: {
    name: "zerosay",
    aliases: ["zerogotto"],
    version: "1.3",
    author: "𝙰𝚈𝙰𝙽 𝙱𝙱𝙴",
    countDown: 5,
    role: 0,
    shortDescription: "Generate audio",
    longDescription: "Send text or reply to a message to generate audio",
    category: "momoi",
    guide: "{p}zerosay <text> or reply to a message with {p}zerosay",
  },

  onStart: async function ({ api, event, message, args }) {
    let tempFilePath = null;

    const safeReact = (emoji) => {
      try {
        api.setMessageReaction(emoji, event.messageID, () => {}, true);
      } catch (_) {}
    };

    try {
      const text = (args.join(" ") || event.messageReply?.body || "").trim();
      if (!text) {
        return message.reply("Provide some text or reply to a message..!");
      }

      safeReact("🍓");

      const audioUrl = `https://xihad-4-x.vercel.app/Tools/Momoi?txt=${encodeURIComponent(text)}&apikey=dhn`;

      const response = await axios.get(audioUrl, {
        responseType: "arraybuffer",
        timeout: 30000,
      });

      let audioBuffer = response.data;
      let contentType = (response.headers["content-type"] || "").toLowerCase();

      // যদি API সরাসরি অডিও না দিয়ে JSON বা Error পাঠায়
      if (contentType.includes("application/json") || contentType.includes("text/")) {
        const rawText = Buffer.from(audioBuffer).toString("utf8");
        let parsed;
        try {
          parsed = JSON.parse(rawText);
        } catch {
          throw new Error(`Invalid API response: ${rawText.slice(0, 120)}`);
        }

        const mediaUrl = parsed.url || parsed.audio || parsed.audioUrl || parsed.data?.url || parsed.result;
        if (typeof mediaUrl === "string" && mediaUrl.startsWith("http")) {
          const mediaRes = await axios.get(mediaUrl, {
            responseType: "arraybuffer",
            timeout: 30000,
          });
          audioBuffer = mediaRes.data;
          contentType = (mediaRes.headers["content-type"] || "").toLowerCase();
        } else {
          throw new Error(parsed.message || parsed.error || "API did not return valid audio");
        }
      }

      let ext = "mp3";
      if (contentType.includes("wav")) ext = "wav";
      else if (contentType.includes("ogg")) ext = "ogg";
      else if (contentType.includes("m4a") || contentType.includes("mp4")) ext = "m4a";

      tempFilePath = path.join(os.tmpdir(), `zerosay_${Date.now()}.${ext}`);
      fs.writeFileSync(tempFilePath, Buffer.from(audioBuffer));

      await message.reply({
        body: "𝚃𝙰𝙺𝙴 𝚉𝙴𝚁𝙾 𝚃𝚆𝙾 𝙻𝙾𝚅𝙴 🍓😫",
        attachment: fs.createReadStream(tempFilePath),
      });

      safeReact("🩷");
    } catch (error) {
      console.error("zerosay error:", error?.message || error);
      safeReact("❌");
      return message.reply("Failed to generate audio ❌");
    } finally {
      if (tempFilePath && fs.existsSync(tempFilePath)) {
        try {
          fs.unlinkSync(tempFilePath);
        } catch (_) {}
      }
    }
  },
};