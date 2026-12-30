const axios = require("axios");
const fs = require("fs");
const path = require("path");
const os = require("os");

let cachedBaseUrl = "";
let lastFetchTime = 0;
const CACHE_DURATION = 10 * 60 * 1000; // 10 minutes cache

const getBaseApiUrl = async () => {
  const now = Date.now();
  if (cachedBaseUrl && now - lastFetchTime < CACHE_DURATION) {
    return cachedBaseUrl;
  }
  const base = await axios.get(
    "https://raw.githubusercontent.com/Mostakim0978/D1PT0/refs/heads/main/baseApiUrl.json",
    { timeout: 10000 }
  );
  const url = (base.data?.api || "").trim().replace(/\/+$/, "");
  if (!url) throw new Error("Base API URL not found");
  cachedBaseUrl = url;
  lastFetchTime = now;
  return cachedBaseUrl;
};

module.exports = {
  config: {
    name: "ss",
    aliases: ["screenshot"],
    version: "1.1",
    author: "dipto",
    countDown: 5,
    role: 2, // শুধু Bot Admin ব্যবহার করতে পারবে (সবার জন্য করতে চাইলে 0 দাও)
    shortDescription: "Take a screenshot of a website",
    description: "Take a screenshot of a website",
    category: "utility",
    guide: {
      en: "{pn} <URL>\nExample: {pn} https://google.com"
    }
  },

  onStart: async function ({ api, event, args }) {
    const { threadID, messageID } = event;
    let targetUrl = args.join(" ").trim();

    if (!targetUrl) {
      return api.sendMessage("❌ Please provide a URL.\nExample: ss https://google.com", threadID, messageID);
    }

    // http:// বা https:// না থাকলে অটো https:// যোগ করা
    if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = "https://" + targetUrl;
    }

    // বেসিক URL ভ্যালিডেশন
    try {
      const parsed = new URL(targetUrl);
      if (!parsed.hostname.includes(".")) throw new Error("Invalid domain");
    } catch {
      return api.sendMessage("❌ Invalid URL! Please enter a valid website link.", threadID, messageID);
    }

    let tempFilePath = null;

    try {
      const apiUrl = await getBaseApiUrl();
      const ssEndpoint = `${apiUrl}/ss?url=${encodeURIComponent(targetUrl)}`;

      const response = await axios.get(ssEndpoint, {
        responseType: "arraybuffer",
        timeout: 35000
      });

      const contentType = (response.headers["content-type"] || "").toLowerCase();
      if (contentType.includes("application/json") || contentType.includes("text/")) {
        const errText = Buffer.from(response.data).toString("utf8").slice(0, 150);
        throw new Error(`API returned non-image response: ${errText}`);
      }

      let ext = "png";
      if (contentType.includes("jpeg") || contentType.includes("jpg")) ext = "jpg";
      else if (contentType.includes("webp")) ext = "webp";

      tempFilePath = path.join(os.tmpdir(), `ss_${Date.now()}.${ext}`);
      fs.writeFileSync(tempFilePath, Buffer.from(response.data));

      await new Promise((resolve, reject) => {
        let settled = false;
        const cb = (err, info) => {
          if (settled) return;
          settled = true;
          if (err) reject(err);
          else resolve(info);
        };
        const ret = api.sendMessage(
          {
            body: `📸 Screenshot Saved <😽\n🔗 URL: ${targetUrl}`,
            attachment: fs.createReadStream(tempFilePath)
          },
          threadID,
          cb,
          messageID
        );
        if (ret && typeof ret.then === "function") {
          ret.then((info) => {
            if (!settled) {
              settled = true;
              resolve(info);
            }
          }).catch((err) => {
            if (!settled) {
              settled = true;
              reject(err);
            }
          });
        }
      });
    } catch (error) {
      console.error("Error taking screenshot:", error?.message || error);
      return api.sendMessage(
        "❌ Failed to take a screenshot. (Website unreachable or API busy)",
        threadID,
        messageID
      );
    } finally {
      if (tempFilePath && fs.existsSync(tempFilePath)) {
        try {
          fs.unlinkSync(tempFilePath);
        } catch (_) {}
      }
    }
  }
};