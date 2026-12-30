const axios = require("axios");
const fs = require("fs");
const path = require("path");
const os = require("os");

module.exports = {
	config: {
		name: "bkashf",
		version: "1.1",
		author: "AYAN",
		countDown: 5,
		role: 0,
		shortDescription: "Create a fake Bkash screenshot",
		longDescription: "Generate a fake Bkash transaction screenshot",
		category: "fun",
		guide: "{pn} <number> - <transaction ID> - <amount>\nExample: {pn} 017xxxxxxxx - TXN12345 - 1000"
	},

	onStart: async function ({ api, event, args, message }) {
		const input = args.join(" ").trim();
		const parts = input.split("-").map(p => p.trim()).filter(Boolean);

		if (parts.length < 3) {
			const prefix = global.GoatBot?.config?.prefix || "/";
			return message.reply(
				`❌ Wrong format!\nUse: ${prefix}bkashf 017xxxxxxxx - TXN12345 - 1000`
			);
		}

		const [number, transaction, amount] = parts;
		const url = `https://masterapi.site/api/bkashf.php?number=${encodeURIComponent(number)}&transaction=${encodeURIComponent(transaction)}&amount=${encodeURIComponent(amount)}`;

		let waitMsgID = null;
		let tempFilePath = null;

		try {
			api.sendMessage(
				"📤 𝗚𝗲𝗻𝗲𝗿𝗮𝘁𝗶𝗻𝗴 𝗳𝗮𝗸𝗲 𝗕𝗸𝗮𝘀𝗵 𝘀𝗰𝗿𝗲𝗲𝗻𝘀𝗵𝗼𝘁... 𝗣𝗹𝗲𝗮𝘀𝗲 𝘄𝗮𝗶𝘁 🕐",
				event.threadID,
				(err, info) => {
					if (!err && info?.messageID) {
						waitMsgID = info.messageID;
						setTimeout(() => {
							api.unsendMessage(waitMsgID, () => {});
						}, 4000);
					}
				}
			);

			const response = await axios.get(url, {
				responseType: "arraybuffer",
				timeout: 25000
			});

			const contentType = (response.headers["content-type"] || "").toLowerCase();
			if (contentType.includes("text/") || contentType.includes("application/json")) {
				throw new Error("API did not return an image");
			}

			tempFilePath = path.join(os.tmpdir(), `bkashf_${Date.now()}.png`);
			fs.writeFileSync(tempFilePath, Buffer.from(response.data));

			await message.reply({
				body: `━━━━━━━━━━━━━━━━━━\n📸 𝗙𝗮𝗸𝗲 𝗕𝗞𝗔𝗦𝗛 𝗦𝗖𝗥𝗘𝗘𝗡𝗦𝗛𝗢𝗧 ✅\n━━━━━━━━━━━━━━━━━━\n\n📱 𝗠𝗼𝗯𝗶𝗹𝗲 𝗡𝘂𝗺𝗯𝗲𝗿 : ${number}\n🧾 𝐓𝐫𝐚𝐧𝐬𝐚𝐜𝐭𝐢𝐨𝐧 𝐈𝐃: ${transaction}\n💵 𝐀𝐦𝐨𝐮𝐧𝐭: ৳${amount}\n\n📤 𝗬𝗼𝘂𝗿 𝗳𝗮𝗸𝗲 𝗕𝗸𝗮𝘀𝗵 𝗿𝗲𝗰𝗲𝗶𝗽𝘁 𝗶𝘀 𝗿𝗲𝗮𝗱𝘆!\n\n━━━━━━━━━━━━━━━━━━\n\n🛠 𝗣𝗼𝘄𝗲𝗿𝗲𝗱 𝗯𝘆: ─꯭─⃝‌‌𝐙𝐄𝐑𝐎 𝐓𝐖𝐎 𝐂𝐇𝐀𝐓𝐁𝐎𝐓\n━━━━━━━━━━━━━━━━━━`,
				attachment: fs.createReadStream(tempFilePath)
			});
		} catch (err) {
			console.error("bkashf error:", err?.message || err);
			return message.reply("❌ An error occurred while generating the screenshot (API might be down).");
		} finally {
			if (tempFilePath && fs.existsSync(tempFilePath)) {
				try {
					fs.unlinkSync(tempFilePath);
				} catch (_) {}
			}
		}
	}
};